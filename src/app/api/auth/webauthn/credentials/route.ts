import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";

export const GET = createHandler({}, async (ctx) => {
  const db = getDb();
  const rows = await db
    .select({
      id: webauthnCredentials.id,
      deviceName: webauthnCredentials.deviceName,
      createdAt: webauthnCredentials.createdAt,
      lastUsedAt: webauthnCredentials.lastUsedAt,
    })
    .from(webauthnCredentials)
    .where(eq(webauthnCredentials.userId, ctx.user.id));
  return jsonOk({
    rows: rows.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
      lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    })),
  });
});
