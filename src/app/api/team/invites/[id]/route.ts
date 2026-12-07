import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { invites } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

export const DELETE = createHandler({ module: "team", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const [row] = await db
    .update(invites)
    .set({ revokedAt: new Date() })
    .where(and(eq(invites.id, params.id), isNull(invites.acceptedAt), isNull(invites.revokedAt)))
    .returning();
  if (!row) throw new ApiError(404, "Invite not found or already used.");

  await recordActivity({
    userId: ctx.user.id,
    action: "user.invite_revoked",
    entityType: "invite",
    entityId: row.id,
    entityName: row.login,
    ip: ctx.ip,
  });
  return jsonOk({ revoked: row.id });
});
