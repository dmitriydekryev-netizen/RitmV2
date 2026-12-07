import { z } from "zod";
import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { modulePermissions, users, notifications } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { canManageUser, requireSuperAdmin, getModuleAccess } from "@/server/auth/guard";
import { revokeAllSessions } from "@/server/auth/session";
import { recordActivity } from "@/server/services/activity";

const patchSchema = z.object({
  role: z.enum(["super_admin", "admin", "manager", "employee"]).optional(),
  status: z.enum(["active", "blocked"]).optional(),
  firstName: z.string().trim().min(1).max(64).optional(),
  lastName: z.string().trim().max(64).optional(),
  email: z.union([z.string().email().max(254), z.literal("")]).optional(),
  telegramChatId: z.union([z.string().trim().max(64), z.literal("")]).optional(),
  access: z
    .record(
      z.enum(["projects", "boards", "monitoring", "wiki", "team", "activity", "settings"]),
      z.object({ view: z.boolean(), manage: z.boolean() })
    )
    .optional(),
});

export const PATCH = createHandler({ module: "team", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(users).where(eq(users.id, params.id)).limit(1);
  const target = rows[0];
  if (!target) throw new ApiError(404, "User not found.");
  if (!canManageUser(ctx.user, target)) {
    throw new ApiError(403, "You cannot manage this user.");
  }
  if (body.role === "super_admin") requireSuperAdmin(ctx);
  if (target.id === ctx.user.id && body.status === "blocked") {
    throw new ApiError(400, "You cannot block your own account.");
  }
  if (target.id === ctx.user.id && body.role && body.role !== target.role) {
    throw new ApiError(400, "You cannot change your own role.");
  }

  const update: Partial<typeof users.$inferInsert> = { updatedAt: new Date() };
  if (body.role !== undefined) update.role = body.role;
  if (body.status !== undefined) update.status = body.status;
  if (body.firstName !== undefined) update.firstName = body.firstName;
  if (body.lastName !== undefined) update.lastName = body.lastName;
  if (body.email !== undefined) update.email = body.email === "" ? null : body.email;
  if (body.telegramChatId !== undefined) update.telegramChatId = body.telegramChatId === "" ? null : body.telegramChatId;

  const [updated] = await db.update(users).set(update).where(eq(users.id, target.id)).returning();

  // Module permission overrides
  if (body.access) {
    for (const [module, perm] of Object.entries(body.access)) {
      await db
        .insert(modulePermissions)
        .values({ userId: target.id, module: module as never, canView: perm.view, canManage: perm.manage, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: [modulePermissions.userId, modulePermissions.module],
          set: { canView: perm.view, canManage: perm.manage, updatedAt: new Date() },
        });
    }
  }

  // Blocking forces all sessions closed.
  if (body.status === "blocked") {
    await revokeAllSessions(target.id);
  }

  await recordActivity({
    userId: ctx.user.id,
    action: body.status ? `user.${body.status === "blocked" ? "blocked" : "unblocked"}` : body.role ? "user.role_changed" : "user.updated",
    entityType: "user",
    entityId: target.id,
    entityName: target.login,
    meta: { changes: body },
    ip: ctx.ip,
  });

  const { passwordHash: _ph, ...safe } = updated;
  return jsonOk({ user: { ...safe, access: body.access ? await getModuleAccess(updated) : undefined } });
});

export const DELETE = createHandler({ module: "team", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(users).where(eq(users.id, params.id)).limit(1);
  const target = rows[0];
  if (!target) throw new ApiError(404, "User not found.");
  if (target.id === ctx.user.id) throw new ApiError(400, "You cannot delete your own account.");
  if (!canManageUser(ctx.user, target)) throw new ApiError(403, "You cannot manage this user.");

  await db.delete(users).where(eq(users.id, target.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "user.deleted",
    entityType: "user",
    entityId: target.id,
    entityName: target.login,
    ip: ctx.ip,
  });

  return jsonOk({ deleted: target.id });
});
