import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { notifications } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { listNotifications } from "@/server/services/activity";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  unread: z.coerce.boolean().optional(),
});

export const GET = createHandler({}, async (ctx) => {
  const q = querySchema.parse(Object.fromEntries(ctx.req.nextUrl.searchParams));
  const result = await listNotifications(ctx.user.id, {
    limit: q.limit,
    offset: q.offset,
    unreadOnly: q.unread,
  });
  return jsonOk(result);
});

export const DELETE = createHandler({}, async (ctx) => {
  const db = getDb();
  await db.delete(notifications).where(eq(notifications.userId, ctx.user.id));
  return jsonOk({ cleared: true });
});
