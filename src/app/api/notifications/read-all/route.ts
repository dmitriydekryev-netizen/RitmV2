import { and, eq, isNull } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";

export const POST = createHandler({}, async (ctx) => {
  const db = getDb();
  await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.userId, ctx.user.id), isNull(notifications.readAt)));
  return jsonOk({ marked: true });
});
