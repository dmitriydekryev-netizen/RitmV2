import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { cards, checklists } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ title: z.string().trim().min(1).max(120).default("Checklist") }).parse(await ctx.req.json());
  const db = getDb();
  const cardRows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  if (cardRows.length === 0) throw new ApiError(404, "Card not found.");

  const [maxRow] = await db.execute<{ max: number | null }>(sql`
    select max(position) as max from checklists where card_id = ${params.id}
  `);

  const [checklist] = await db
    .insert(checklists)
    .values({ cardId: params.id, title: body.title, position: (maxRow?.max ?? -1) + 1 })
    .returning();

  return jsonOk({ checklist: { id: checklist.id, title: checklist.title, position: checklist.position, items: [] } }, { status: 201 });
});
