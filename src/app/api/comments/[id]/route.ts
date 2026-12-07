import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { comments } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ body: z.string().trim().min(1).max(8000) }).parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(comments).where(eq(comments.id, params.id)).limit(1);
  const comment = rows[0];
  if (!comment) throw new ApiError(404, "Comment not found.");
  // Authors edit their own comments; admins may edit any.
  if (comment.userId !== ctx.user.id && ctx.user.role !== "super_admin" && ctx.user.role !== "admin") {
    throw new ApiError(403, "You can only edit your own comments.");
  }
  const [updated] = await db
    .update(comments)
    .set({ body: body.body, updatedAt: new Date() })
    .where(eq(comments.id, comment.id))
    .returning();
  return jsonOk({ comment: updated });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(comments).where(eq(comments.id, params.id)).limit(1);
  const comment = rows[0];
  if (!comment) throw new ApiError(404, "Comment not found.");
  if (comment.userId !== ctx.user.id && ctx.user.role !== "super_admin" && ctx.user.role !== "admin") {
    throw new ApiError(403, "You can only delete your own comments.");
  }
  await db.delete(comments).where(eq(comments.id, comment.id));
  return jsonOk({ deleted: comment.id });
});
