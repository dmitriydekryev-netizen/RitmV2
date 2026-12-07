import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { checklists } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ title: z.string().trim().min(1).max(120) }).parse(await ctx.req.json());
  const db = getDb();
  const [updated] = await db
    .update(checklists)
    .set({ title: body.title })
    .where(eq(checklists.id, params.id))
    .returning();
  if (!updated) throw new ApiError(404, "Checklist not found.");
  return jsonOk({ checklist: updated });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const [deleted] = await db.delete(checklists).where(eq(checklists.id, params.id)).returning();
  if (!deleted) throw new ApiError(404, "Checklist not found.");
  return jsonOk({ deleted: deleted.id });
});
