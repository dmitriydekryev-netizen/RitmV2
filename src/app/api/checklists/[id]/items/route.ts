import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { checklistItems, checklists } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ text: z.string().trim().min(1).max(500) }).parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(checklists).where(eq(checklists.id, params.id)).limit(1);
  if (rows.length === 0) throw new ApiError(404, "Checklist not found.");

  const [maxRow] = await db.execute<{ max: number | null }>(sql`
    select max(position) as max from checklist_items where checklist_id = ${params.id}
  `);

  const [item] = await db
    .insert(checklistItems)
    .values({ checklistId: params.id, text: body.text, position: (maxRow?.max ?? -1) + 1 })
    .returning();

  return jsonOk({ item: { id: item.id, text: item.text, done: item.done, position: item.position } }, { status: 201 });
});
