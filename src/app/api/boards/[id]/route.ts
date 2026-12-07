import { z } from "zod";
import { and, asc, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { boardColumns, boards, cards, labels, projects } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import { decorateCards } from "@/server/services/cards";
import type { BoardColumnDto, BoardDto, LabelDto } from "@/lib/types";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  description: z.string().trim().max(2000).optional(),
  projectId: z.string().uuid().nullable().optional(),
  archived: z.boolean().optional(),
});

export const GET = createHandler({ module: "boards", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const boardRows = await db.select().from(boards).where(eq(boards.id, params.id)).limit(1);
  const board = boardRows[0];
  if (!board) throw new ApiError(404, "Board not found.");

  const projectRows = board.projectId
    ? await db.select({ name: projects.name }).from(projects).where(eq(projects.id, board.projectId)).limit(1)
    : [];

  const columnRows = await db
    .select()
    .from(boardColumns)
    .where(eq(boardColumns.boardId, board.id))
    .orderBy(asc(boardColumns.position));

  const cardRows = await db
    .select()
    .from(cards)
    .where(and(eq(cards.boardId, board.id), isNull(cards.archivedAt)))
    .orderBy(asc(cards.position), asc(cards.createdAt));

  const decorated = await decorateCards(cardRows);
  const byColumn = new Map<string, typeof decorated>();
  for (const card of decorated) {
    const list = byColumn.get(card.columnId) ?? [];
    list.push(card);
    byColumn.set(card.columnId, list);
  }

  const labelRows = await db.select().from(labels).where(eq(labels.boardId, board.id));

  const columns: BoardColumnDto[] = columnRows.map((c) => ({
    id: c.id,
    boardId: c.boardId,
    name: c.name,
    color: c.color,
    position: c.position,
    wipLimit: c.wipLimit,
    cards: byColumn.get(c.id) ?? [],
  }));

  const boardDto: BoardDto = {
    id: board.id,
    name: board.name,
    description: board.description,
    projectId: board.projectId,
    projectName: projectRows[0]?.name ?? null,
    createdById: board.createdById,
    archivedAt: board.archivedAt?.toISOString() ?? null,
    createdAt: board.createdAt.toISOString(),
    updatedAt: board.updatedAt.toISOString(),
  };

  return jsonOk({ board: boardDto, columns, labels: labelRows });
});

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const boardRows = await db.select().from(boards).where(eq(boards.id, params.id)).limit(1);
  const board = boardRows[0];
  if (!board) throw new ApiError(404, "Board not found.");

  const update: Partial<typeof boards.$inferInsert> = { updatedAt: new Date() };
  if (body.name !== undefined) update.name = body.name;
  if (body.description !== undefined) update.description = body.description;
  if (body.projectId !== undefined) update.projectId = body.projectId;
  if (body.archived !== undefined) update.archivedAt = body.archived ? new Date() : null;

  const [updated] = await db.update(boards).set(update).where(eq(boards.id, board.id)).returning();

  await recordActivity({
    userId: ctx.user.id,
    action: body.archived !== undefined ? (body.archived ? "board.archived" : "board.unarchived") : "board.updated",
    entityType: "board",
    entityId: board.id,
    entityName: updated.name,
    ip: ctx.ip,
  });

  return jsonOk({ board: updated });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const boardRows = await db.select().from(boards).where(eq(boards.id, params.id)).limit(1);
  const board = boardRows[0];
  if (!board) throw new ApiError(404, "Board not found.");

  await db.delete(boards).where(eq(boards.id, board.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "board.deleted",
    entityType: "board",
    entityId: board.id,
    entityName: board.name,
    ip: ctx.ip,
  });
  return jsonOk({ deleted: board.id });
});
