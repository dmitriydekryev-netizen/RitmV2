import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { labels } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

const createSchema = z.object({
  name: z.string().trim().min(1).max(40),
  color: z.enum(["red", "orange", "amber", "green", "blue", "violet", "pink", "neutral"]).default("red"),
});

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();
  const [label] = await db
    .insert(labels)
    .values({ boardId: params.id, name: body.name, color: body.color })
    .returning();
  return jsonOk({ label }, { status: 201 });
});
