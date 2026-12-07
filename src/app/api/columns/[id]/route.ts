import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, cards } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(64).optional(),
  color: z.enum(["neutral", "info", "success", "warning", "danger", "accent"]).optional(),
  wipLimit: z.number().int().min(1).max(999).nullable().optional(),
  position: z.number().int().min(0).optional(),
});

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(boardColumns).where(eq(boardColumns.id, params.id)).limit(1);
  const column = rows[0];
  if (!column) throw new ApiError(404, "Column not found.");

  const update: Partial<typeof boardColumns.$inferInsert> = {};
  if (body.name !== undefined) update.name = body.name;
  if (body.color !== undefined) update.color = body.color;
  if (body.wipLimit !== undefined) update.wipLimit = body.wipLimit;

  if (body.position !== undefined && body.position !== column.position) {
    // shift sibling columns to make room
    const siblingRows = await db
      .select({ id: boardColumns.id, position: boardColumns.position })
      .from(boardColumns)
      .where(eq(boardColumns.boardId, column.boardId));
    const ordered = siblingRows
      .filter((s) => s.id !== column.id)
      .sort((a, b) => a.position - b.position);
    ordered.splice(body.position, 0, { id: column.id, position: body.position });
    for (let i = 0; i < ordered.length; i++) {
      await db.update(boardColumns).set({ position: i }).where(eq(boardColumns.id, ordered[i].id));
    }
  }

  if (Object.keys(update).length > 0) {
    await db.update(boardColumns).set(update).where(eq(boardColumns.id, column.id));
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "column.updated",
    entityType: "board",
    entityId: column.boardId,
    entityName: body.name ?? column.name,
    ip: ctx.ip,
  });

  return jsonOk({ updated: params.id });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(boardColumns).where(eq(boardColumns.id, params.id)).limit(1);
  const column = rows[0];
  if (!column) throw new ApiError(404, "Column not found.");

  const [countRow] = await db.execute<{ count: string }>(sql`
    select count(*)::int as count from cards where column_id = ${column.id} and archived_at is null
  `);
  if (Number(countRow?.count ?? 0) > 0) {
    throw new ApiError(409, "Move or archive the cards in this column before deleting it.");
  }

  await db.delete(boardColumns).where(eq(boardColumns.id, column.id));
  // Re-number remaining columns on the board.
  const remaining = await db
    .select({ id: boardColumns.id })
    .from(boardColumns)
    .where(eq(boardColumns.boardId, column.boardId))
    .orderBy(boardColumns.position);
  for (let i = 0; i < remaining.length; i++) {
    await db.update(boardColumns).set({ position: i }).where(eq(boardColumns.id, remaining[i].id));
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "column.deleted",
    entityType: "board",
    entityId: column.boardId,
    entityName: column.name,
    ip: ctx.ip,
  });

  return jsonOk({ deleted: params.id });
});
