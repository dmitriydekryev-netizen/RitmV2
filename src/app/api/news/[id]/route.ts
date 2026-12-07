import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { newsLikes, newsPosts } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

const patchSchema = z.object({
  title: z.string().min(2).max(200).optional(),
  content: z.string().max(20000).optional(),
  category: z.string().max(40).optional(),
  pinned: z.boolean().optional(),
});

function isOwnerOrAdmin(authorId: string, ctx: { user: { id: string; role: string } }) {
  return authorId === ctx.user.id || ctx.user.role === "super_admin" || ctx.user.role === "admin";
}

export const PATCH = createHandler({}, async (ctx, params) => {
  const db = getDb();
  const id = params.id;
  const [post] = await db.select().from(newsPosts).where(eq(newsPosts.id, id));
  if (!post) throw new ApiError(404, "News post not found");
  if (!isOwnerOrAdmin(post.authorId, ctx)) throw new ApiError(403, "Not allowed");
  const body = patchSchema.parse(await ctx.req.json());
  const canPin = ctx.user.role === "super_admin" || ctx.user.role === "admin";
  const [row] = await db
    .update(newsPosts)
    .set({
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.content !== undefined ? { content: body.content } : {}),
      ...(body.category !== undefined ? { category: body.category } : {}),
      ...(body.pinned !== undefined && canPin ? { pinned: body.pinned } : {}),
      updatedAt: new Date(),
    })
    .where(eq(newsPosts.id, id))
    .returning();
  return jsonOk({ post: row });
});

export const DELETE = createHandler({}, async (ctx, params) => {
  const db = getDb();
  const [post] = await db.select().from(newsPosts).where(eq(newsPosts.id, params.id));
  if (!post) throw new ApiError(404, "News post not found");
  if (!isOwnerOrAdmin(post.authorId, ctx)) throw new ApiError(403, "Not allowed");
  await db.delete(newsLikes).where(eq(newsLikes.postId, params.id));
  await db.delete(newsPosts).where(eq(newsPosts.id, params.id));
  return jsonOk({ deleted: true });
});
