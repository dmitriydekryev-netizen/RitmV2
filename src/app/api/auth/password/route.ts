import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { hashPassword, verifyPassword, passwordStrengthError } from "@/server/auth/password";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const schema = z.object({
  currentPassword: z.string().min(1),
  newPassword: z.string().min(10).max(256),
});

export const POST = createHandler({}, async (ctx) => {
  const body = schema.parse(await ctx.req.json());
  const strengthError = passwordStrengthError(body.newPassword);
  if (strengthError) throw new ApiError(422, strengthError);
  if (body.currentPassword === body.newPassword) {
    throw new ApiError(422, "The new password must differ from the current one.");
  }

  const db = getDb();
  const rows = await db.select().from(users).where(eq(users.id, ctx.user.id)).limit(1);
  const user = rows[0];
  if (!user) throw new ApiError(404, "User not found.");

  const valid = await verifyPassword(body.currentPassword, user.passwordHash);
  if (!valid) throw new ApiError(403, "The current password is incorrect.");

  const passwordHash = await hashPassword(body.newPassword);
  await db.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, user.id));

  await recordActivity({
    userId: user.id,
    action: "auth.password_changed",
    entityType: "user",
    entityId: user.id,
    entityName: user.login,
    ip: ctx.ip,
  });

  return jsonOk({ changed: true });
});
