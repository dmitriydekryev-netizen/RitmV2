import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, boards, cards, notifications, cardAssignees, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity, notify } from "@/server/services/activity";
import { decorateCards } from "@/server/services/cards";

const createSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(20000).default(""),
  columnId: z.string().uuid().optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).default("medium"),
  dueDate: z.string().datetime().nullable().optional(),
  assigneeIds: z.array(z.string().uuid()).default([]),
  labelIds: z.array(z.string().uuid()).default([]),
});

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  const boardRows = await db.select().from(boards).where(eq(boards.id, params.id)).limit(1);
  if (boardRows.length === 0) throw new ApiError(404, "Board not found.");

  let columnId = body.columnId;
  if (!columnId) {
    const first = await db
      .select()
      .from(boardColumns)
      .where(eq(boardColumns.boardId, params.id))
      .orderBy(boardColumns.position)
      .limit(1);
    if (first.length === 0) throw new ApiError(400, "The board has no columns. Create a column first.");
    columnId = first[0].id;
  } else {
    const colRows = await db
      .select()
      .from(boardColumns)
      .where(and(eq(boardColumns.id, columnId), eq(boardColumns.boardId, params.id)))
      .limit(1);
    if (colRows.length === 0) throw new ApiError(404, "Column not found on this board.");
  }

  const [maxRow] = await db.execute<{ max: number | null }>(sql`
    select max(position) as max from cards where column_id = ${columnId} and archived_at is null
  `);

  const [card] = await db
    .insert(cards)
    .values({
      boardId: params.id,
      columnId,
      title: body.title,
      description: body.description,
      priority: body.priority,
      dueDate: body.dueDate ? new Date(body.dueDate) : null,
      position: (maxRow?.max ?? -1) + 1,
      createdById: ctx.user.id,
    })
    .returning();

  for (const userId of body.assigneeIds) {
    await db.insert(cardAssignees).values({ cardId: card.id, userId }).onConflictDoNothing();
  }
  if (body.labelIds.length > 0) {
    const { cardLabels } = await import("@/server/db/schema");
    for (const labelId of body.labelIds) {
      await db.insert(cardLabels).values({ cardId: card.id, labelId }).onConflictDoNothing();
    }
  }

  // Notify assignees
  for (const userId of body.assigneeIds) {
    if (userId === ctx.user.id) continue;
    await notify({
      userId,
      type: "task_assigned",
      title: `New task assigned: ${card.title}`,
      body: `You were added as an assignee by ${ctx.user.login}.`,
      link: `/boards/${params.id}?card=${card.id}`,
    });
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "card.created",
    entityType: "card",
    entityId: card.id,
    entityName: card.title,
    ip: ctx.ip,
  });

  const [dto] = await decorateCards([card]);
  return jsonOk({ card: dto }, { status: 201 });
});
