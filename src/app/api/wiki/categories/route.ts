import { z } from "zod";
import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { wikiCategories } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const GET = createHandler({ module: "wiki", level: "view" }, async () => {
  const db = getDb();
  const rows = await db.select().from(wikiCategories).orderBy(asc(wikiCategories.position), asc(wikiCategories.name));
  const counts = await db.execute<{ category_id: string; count: string }>(sql`
    select category_id, count(*)::int as count from wiki_pages group by category_id
  `);
  const countMap = new Map(counts.map((c) => [c.category_id, Number(c.count)]));
  return jsonOk({
    categories: rows.map((r) => ({
      id: r.id,
      name: r.name,
      parentId: r.parentId,
      position: r.position,
      pageCount: countMap.get(r.id) ?? 0,
    })),
  });
});

export const POST = createHandler({ module: "wiki", level: "manage" }, async (ctx) => {
  const body = z
    .object({
      name: z.string().trim().min(1).max(80),
      parentId: z.string().uuid().nullable().optional(),
      position: z.number().int().min(0).optional(),
    })
    .parse(await ctx.req.json());
  const db = getDb();
  const [category] = await db
    .insert(wikiCategories)
    .values({ name: body.name, parentId: body.parentId ?? null, position: body.position ?? 0 })
    .returning();
  return jsonOk({ category }, { status: 201 });
});

export const DELETE = createHandler({ module: "wiki", level: "manage" }, async (ctx) => {
  const body = z.object({ id: z.string().uuid() }).parse(await ctx.req.json());
  const db = getDb();
  const [deleted] = await db.delete(wikiCategories).where(eq(wikiCategories.id, body.id)).returning();
  if (!deleted) throw new ApiError(404, "Category not found.");
  return jsonOk({ deleted: deleted.id });
});
