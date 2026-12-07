import { and, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { newsLikes, newsPosts } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

/** Toggle a like on a news post. */
export const POST = createHandler({}, async (ctx, params) => {
  const db = getDb();
  const [post] = await db.select().from(newsPosts).where(eq(newsPosts.id, params.id));
  if (!post) throw new ApiError(404, "News post not found");
  const [existing] = await db
    .select()
    .from(newsLikes)
    .where(and(eq(newsLikes.postId, params.id), eq(newsLikes.userId, ctx.user.id)));
  if (existing) {
    await db.delete(newsLikes).where(eq(newsLikes.id, existing.id));
  } else {
    await db.insert(newsLikes).values({ postId: params.id, userId: ctx.user.id });
  }
  return jsonOk({ liked: !existing });
});
