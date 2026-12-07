import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const DELETE = createHandler({}, async (ctx, params) => {
  const db = getDb();
  const [row] = await db
    .select()
    .from(webauthnCredentials)
    .where(and(eq(webauthnCredentials.id, params.id), eq(webauthnCredentials.userId, ctx.user.id)));
  if (!row) throw new ApiError(404, "Device not found");
  await db.delete(webauthnCredentials).where(eq(webauthnCredentials.id, row.id));
  return jsonOk({ deleted: true });
});
