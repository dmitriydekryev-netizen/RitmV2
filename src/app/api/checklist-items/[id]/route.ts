import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { checklistItems } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

const patchSchema = z.object({
  text: z.string().trim().min(1).max(500).optional(),
  done: z.boolean().optional(),
  position: z.number().int().min(0).optional(),
});

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();

  const update: Partial<typeof checklistItems.$inferInsert> = {};
  if (body.text !== undefined) update.text = body.text;
  if (body.done !== undefined) {
    update.done = body.done;
    update.completedAt = body.done ? new Date() : null;
    update.completedById = body.done ? ctx.user.id : null;
  }
  if (body.position !== undefined) update.position = body.position;

  const [updated] = await db
    .update(checklistItems)
    .set(update)
    .where(eq(checklistItems.id, params.id))
    .returning();
  if (!updated) throw new ApiError(404, "Checklist item not found.");

  return jsonOk({ item: { id: updated.id, text: updated.text, done: updated.done, position: updated.position } });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const [deleted] = await db.delete(checklistItems).where(eq(checklistItems.id, params.id)).returning();
  if (!deleted) throw new ApiError(404, "Checklist item not found.");
  return jsonOk({ deleted: deleted.id });
});
