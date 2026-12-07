import { randomBytes, createHash } from "node:crypto";
import { z } from "zod";
import { and, desc, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { invites, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { requireSuperAdmin } from "@/server/auth/guard";
import { recordActivity, notifyAdmins } from "@/server/services/activity";

const createSchema = z.object({
  login: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9._-]+$/, "Login may contain letters, digits, dots, dashes and underscores."),
  email: z.union([z.string().email().max(254), z.literal("")]).optional(),
  role: z.enum(["admin", "manager", "employee"]).default("employee"),
  expiresInDays: z.number().int().min(1).max(30).default(7),
});

export const GET = createHandler({ module: "team", level: "manage" }, async () => {
  const db = getDb();
  const rows = await db
    .select({
      id: invites.id,
      login: invites.login,
      email: invites.email,
      role: invites.role,
      expiresAt: invites.expiresAt,
      acceptedAt: invites.acceptedAt,
      revokedAt: invites.revokedAt,
      createdAt: invites.createdAt,
      createdBy: users.login,
    })
    .from(invites)
    .leftJoin(users, eq(invites.createdById, users.id))
    .orderBy(desc(invites.createdAt))
    .limit(50);
  return jsonOk({ invites: rows });
});

export const POST = createHandler({ module: "team", level: "manage" }, async (ctx) => {
  requireSuperAdmin(ctx);
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  const existing = await db.select({ id: users.id }).from(users).where(eq(users.login, body.login.toLowerCase())).limit(1);
  if (existing.length > 0) throw new ApiError(409, "A user with this login already exists.");

  const pendingInvite = await db
    .select({ id: invites.id })
    .from(invites)
    .where(and(eq(invites.login, body.login.toLowerCase()), isNull(invites.acceptedAt), isNull(invites.revokedAt)))
    .limit(1);
  if (pendingInvite.length > 0) throw new ApiError(409, "An active invite for this login already exists.");

  const token = randomBytes(24).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const expiresAt = new Date(Date.now() + body.expiresInDays * 86_400_000);

  const [invite] = await db
    .insert(invites)
    .values({
      login: body.login.toLowerCase(),
      email: body.email === "" ? null : body.email ?? null,
      role: body.role,
      tokenHash,
      createdById: ctx.user.id,
      expiresAt,
    })
    .returning();

  const appUrl = process.env.APP_URL ?? `http://${ctx.req.headers.get("host")}`;
  const link = `${appUrl}/invite/${token}`;

  await recordActivity({
    userId: ctx.user.id,
    action: "user.invited",
    entityType: "invite",
    entityId: invite.id,
    entityName: invite.login,
    meta: { role: invite.role, expiresAt },
    ip: ctx.ip,
  });
  await notifyAdmins({
    type: "user_invited",
    title: `Invitation created: ${invite.login}`,
    body: `Role: ${invite.role}. Share the invite link to complete registration.`,
  });

  return jsonOk({
    invite: {
      id: invite.id,
      login: invite.login,
      email: invite.email,
      role: invite.role,
      expiresAt: invite.expiresAt,
      createdAt: invite.createdAt,
    },
    link,
  });
});
