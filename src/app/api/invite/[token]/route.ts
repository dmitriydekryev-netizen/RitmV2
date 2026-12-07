import { createHash } from "node:crypto";
import { and, eq, isNull, gt } from "drizzle-orm";
import { getDb } from "@/server/db";
import { invites } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

/** Public: inspect an invite before accepting. */
export const GET = createHandler({ public: true, skipCsrf: true }, async (_ctx, params) => {
  const tokenHash = createHash("sha256").update(params.token).digest("hex");
  const db = getDb();
  const rows = await db
    .select({
      id: invites.id,
      login: invites.login,
      email: invites.email,
      role: invites.role,
      expiresAt: invites.expiresAt,
    })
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
  if (rows.length === 0) throw new ApiError(404, "This invitation is invalid, expired or already used.");
  return jsonOk({ invite: rows[0] });
});
