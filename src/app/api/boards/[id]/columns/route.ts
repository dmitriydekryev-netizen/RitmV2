import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, boards } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const createSchema = z.object({
  name: z.string().trim().min(1).max(64),
  color: z.enum(["neutral", "info", "success", "warning", "danger", "accent"]).default("neutral"),
  wipLimit: z.number().int().min(1).max(999).nullable().optional(),
});

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();
  const boardRows = await db.select().from(boards).where(eq(boards.id, params.id)).limit(1);
  if (boardRows.length === 0) throw new ApiError(404, "Board not found.");

  const [maxRow] = await db.execute<{ max: number | null }>(sql`
    select max(position) as max from board_columns where board_id = ${params.id}
  `);
  const position = (maxRow?.max ?? -1) + 1;

  const [column] = await db
    .insert(boardColumns)
    .values({
      boardId: params.id,
      name: body.name,
      color: body.color,
      wipLimit: body.wipLimit ?? null,
      position,
    })
    .returning();

  await recordActivity({
    userId: ctx.user.id,
    action: "column.created",
    entityType: "board",
    entityId: params.id,
    entityName: body.name,
    ip: ctx.ip,
  });

  return jsonOk({ column }, { status: 201 });
});

/** Reorder columns: body = { order: string[] } */
export const PUT = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ order: z.array(z.string().uuid()).min(1) }).parse(await ctx.req.json());
  const db = getDb();
  for (let i = 0; i < body.order.length; i++) {
    await db
      .update(boardColumns)
      .set({ position: i })
      .where(eq(boardColumns.id, body.order[i]));
  }
  return jsonOk({ order: body.order });
});
