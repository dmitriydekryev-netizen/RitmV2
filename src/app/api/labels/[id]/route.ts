import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { labels } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(40).optional(),
  color: z.enum(["red", "orange", "amber", "green", "blue", "violet", "pink", "neutral"]).optional(),
});

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const [updated] = await db.update(labels).set(body).where(eq(labels.id, params.id)).returning();
  if (!updated) throw new ApiError(404, "Label not found.");
  return jsonOk({ label: updated });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const [deleted] = await db.delete(labels).where(eq(labels.id, params.id)).returning();
  if (!deleted) throw new ApiError(404, "Label not found.");
  return jsonOk({ deleted: deleted.id });
});
