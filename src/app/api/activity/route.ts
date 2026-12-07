import { z } from "zod";
import { createHandler, jsonOk } from "@/server/api-route";
import { listActivity } from "@/server/services/activity";

const querySchema = z.object({
  limit: z.coerce.number().int().min(1).max(200).optional(),
  offset: z.coerce.number().int().min(0).optional(),
  userId: z.string().uuid().optional(),
});

export const GET = createHandler({ module: "activity", level: "view" }, async (ctx) => {
  const q = querySchema.parse(Object.fromEntries(ctx.req.nextUrl.searchParams));
  const rows = await listActivity({
    limit: q.limit ?? 50,
    offset: q.offset ?? 0,
    userId: q.userId,
  });
  return jsonOk({ rows });
});
