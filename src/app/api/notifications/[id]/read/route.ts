import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const POST = createHandler({}, async (ctx, params) => {
  const id = params.id;
  const db = getDb();
  const updated = await db
    .update(notifications)
    .set({ readAt: new Date() })
    .where(and(eq(notifications.id, id), eq(notifications.userId, ctx.user.id)))
    .returning({ id: notifications.id });
  if (updated.length === 0) throw new ApiError(404, "Notification not found.");
  return jsonOk({ id: updated[0].id });
});
