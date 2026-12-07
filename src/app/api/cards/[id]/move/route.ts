import { z } from "zod";
import { asc, eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, cards, cardAssignees } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { notify } from "@/server/services/activity";

const moveSchema = z.object({
  columnId: z.string().uuid(),
  position: z.number().int().min(0),
});

/**
 * Drag & Drop move endpoint. Reorders a card within its column or moves it
 * between columns, keeping contiguous integer positions.
 */
export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = moveSchema.parse(await ctx.req.json());
  const db = getDb();

  const rows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  const card = rows[0];
  if (!card) throw new ApiError(404, "Card not found.");

  const colRows = await db.select().from(boardColumns).where(eq(boardColumns.id, body.columnId)).limit(1);
  const targetCol = colRows[0];
  if (!targetCol || targetCol.boardId !== card.boardId) {
    throw new ApiError(404, "Target column not found on this board.");
  }

  const sameColumn = card.columnId === body.columnId;

  // Collect siblings of the target column (excluding the moved card), ordered.
  const siblings = await db
    .select({ id: cards.id })
    .from(cards)
    .where(sql`${cards.columnId} = ${body.columnId} and ${cards.id} != ${card.id} and ${cards.archivedAt} is null`)
    .orderBy(asc(cards.position), asc(cards.createdAt));

  const insertAt = Math.max(0, Math.min(body.position, siblings.length));
  siblings.splice(insertAt, 0, { id: card.id });

  // Persist new positions and column assignment.
  await db
    .update(cards)
    .set({ columnId: body.columnId, updatedAt: new Date() })
    .where(eq(cards.id, card.id));
  for (let i = 0; i < siblings.length; i++) {
    await db.update(cards).set({ position: i }).where(eq(cards.id, siblings[i].id));
  }

  // Moving into a "Done"-like state when column renamed Done is not enforced;
  // completion is managed explicitly via the card checkbox.

  // Status change notification to assignees (column change)
  if (!sameColumn) {
    const assignees = await db
      .select({ userId: cardAssignees.userId })
      .from(cardAssignees)
      .where(eq(cardAssignees.cardId, card.id));
    for (const a of assignees) {
      if (a.userId === ctx.user.id) continue;
      await notify({
        userId: a.userId,
        type: "task_status",
        title: `Task moved: ${card.title}`,
        body: `Moved to column "${targetCol.name}".`,
        link: `/boards/${card.boardId}?card=${card.id}`,
      });
    }
  }

  return jsonOk({
    cardId: card.id,
    columnId: body.columnId,
    order: siblings.map((s) => s.id),
  });
});
