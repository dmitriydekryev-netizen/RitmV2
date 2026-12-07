import { createHash } from "node:crypto";
import { z } from "zod";
import { and, eq, isNull, gt } from "drizzle-orm";
import { getDb } from "@/server/db";
import { invites, modulePermissions, users, userSettings } from "@/server/db/schema";
import { hashPassword, passwordStrengthError } from "@/server/auth/password";
import { createSession, getClientMeta } from "@/server/auth/session";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity, notifyAdmins } from "@/server/services/activity";

const schema = z.object({
  token: z.string().min(10),
  firstName: z.string().trim().min(1).max(64),
  lastName: z.string().trim().max(64).default(""),
  password: z.string().min(10).max(256),
});

/** Public: accept an invitation and create the account. */
export const POST = createHandler({ public: true }, async (_ctx) => {
  const body = schema.parse(await _ctx.req.json());
  const strengthError = passwordStrengthError(body.password);
  if (strengthError) throw new ApiError(422, strengthError);

  const tokenHash = createHash("sha256").update(body.token).digest("hex");
  const db = getDb();
  const rows = await db
    .select()
    .from(invites)
    .where(
      and(
        eq(invites.tokenHash, tokenHash),
        isNull(invites.acceptedAt),
        isNull(invites.revokedAt),
        gt(invites.expiresAt, new Date())
      )
    )
    .limit(1);
  const invite = rows[0];
  if (!invite) throw new ApiError(404, "This invitation is invalid, expired or already used.");

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.login, invite.login)).limit(1);
  if (existing.length > 0) throw new ApiError(409, "A user with this login already exists.");

  const passwordHash = await hashPassword(body.password);
  const [user] = await db
    .insert(users)
    .values({
      login: invite.login,
      email: invite.email,
      passwordHash,
      firstName: body.firstName,
      lastName: body.lastName,
      role: invite.role,
      status: "active",
      invitedById: invite.createdById,
    })
    .returning();

  await db.insert(userSettings).values({ userId: user.id }).onConflictDoNothing();
  for (const m of ["projects", "boards", "monitoring", "wiki", "team", "activity", "settings"] as const) {
    const defaults =
      m === "projects" || m === "boards" || m === "wiki"
        ? { view: true, manage: invite.role !== "employee" }
        : m === "monitoring"
          ? { view: true, manage: invite.role !== "employee" }
          : m === "team"
            ? { view: true, manage: false }
            : m === "activity"
              ? { view: invite.role !== "employee", manage: false }
              : { view: true, manage: false };
    await db
      .insert(modulePermissions)
      .values({ userId: user.id, module: m, canView: defaults.view, canManage: defaults.manage })
      .onConflictDoNothing();
  }

  await db.update(invites).set({ acceptedAt: new Date() }).where(eq(invites.id, invite.id));

  const meta = await getClientMeta();
  await createSession(user.id, meta.ip, meta.userAgent);
  await recordActivity({
    userId: user.id,
    action: "user.invite_accepted",
    entityType: "user",
    entityId: user.id,
    entityName: user.login,
    ip: meta.ip,
  });
  await notifyAdmins({
    type: "user_invited",
    title: `New team member: ${user.login}`,
    body: `${body.firstName} ${body.lastName}`.trim() + ` joined as ${invite.role}.`,
  });

  return jsonOk({ user: { id: user.id, login: user.login, role: user.role } });
});
