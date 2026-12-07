import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  boardColumns,
  boards,
  cardAssignees,
  cardLabels,
  cards,
  checklistItems,
  checklists,
  comments,
  labels,
  users,
  attachments,
} from "@/server/db/schema";
import type { CardDto, LabelDto, UserDto } from "@/lib/types";

export function userDto(u: {
  id: string;
  login: string;
  firstName: string;
  lastName: string;
  role: string;
  avatarPath: string | null;
}): UserDto {
  return {
    id: u.id,
    login: u.login,
    email: null,
    firstName: u.firstName,
    lastName: u.lastName,
    role: u.role as UserDto["role"],
    status: "active",
    avatarPath: u.avatarPath,
    telegramChatId: null,
    lastLoginAt: null,
    createdAt: "",
    name: `${u.firstName} ${u.lastName}`.trim() || u.login,
  };
}

/** Loads assignees, labels and checklist/comment counts for a set of cards. */
export async function decorateCards(cardRows: (typeof cards.$inferSelect)[]): Promise<CardDto[]> {
  const db = getDb();
  if (cardRows.length === 0) return [];
  const ids = cardRows.map((c) => c.id);

  const assigneeRows = await db
    .select({
      cardId: cardAssignees.cardId,
      id: users.id,
      login: users.login,
      firstName: users.firstName,
      lastName: users.lastName,
      role: users.role,
      avatarPath: users.avatarPath,
    })
    .from(cardAssignees)
    .innerJoin(users, eq(cardAssignees.userId, users.id))
    .where(inArray(cardAssignees.cardId, ids));

  const labelRows = await db
    .select({ cardId: cardLabels.cardId, id: labels.id, name: labels.name, color: labels.color })
    .from(cardLabels)
    .innerJoin(labels, eq(cardLabels.labelId, labels.id))
    .where(inArray(cardLabels.cardId, ids));

  const idList = sql.join(ids.map((id) => sql`${id}`), sql`, `);

  const checklistAgg = await db.execute<{ card_id: string; total: string; done: string }>(sql`
    select cl.card_id,
           count(ci.id)::int as total,
           count(ci.id) filter (where ci.done)::int as done
    from checklists cl left join checklist_items ci on ci.checklist_id = cl.id
    where cl.card_id in (${idList})
    group by cl.card_id
  `);

  const commentAgg = await db.execute<{ card_id: string; count: string }>(sql`
    select card_id, count(*)::int as count from comments where card_id in (${idList}) group by card_id
  `);

  const attachmentAgg = await db.execute<{ card_id: string; count: string }>(sql`
    select card_id, count(*)::int as count from attachments where card_id in (${idList}) group by card_id
  `);

  const assigneeMap = new Map<string, UserDto[]>();
  for (const a of assigneeRows) {
    const list = assigneeMap.get(a.cardId) ?? [];
    list.push(userDto(a));
    assigneeMap.set(a.cardId, list);
  }
  const labelMap = new Map<string, LabelDto[]>();
  for (const l of labelRows) {
    const list = labelMap.get(l.cardId) ?? [];
    list.push({ id: l.id, name: l.name, color: l.color });
    labelMap.set(l.cardId, list);
  }
  const checklistMap = new Map( checklistAgg.map((r) => [r.card_id, { total: Number(r.total), done: Number(r.done) }]) );
  const commentMap = new Map(commentAgg.map((r) => [r.card_id, Number(r.count)]));
  const attachmentMap = new Map(attachmentAgg.map((r) => [r.card_id, Number(r.count)]));

  return cardRows.map((c) => ({
    id: c.id,
    boardId: c.boardId,
    columnId: c.columnId,
    title: c.title,
    description: c.description,
    priority: c.priority,
    position: c.position,
    dueDate: c.dueDate?.toISOString() ?? null,
    startDate: c.startDate?.toISOString() ?? null,
    createdAt: c.createdAt.toISOString(),
    updatedAt: c.updatedAt.toISOString(),
    completedAt: c.completedAt?.toISOString() ?? null,
    assignees: assigneeMap.get(c.id) ?? [],
    labels: labelMap.get(c.id) ?? [],
    checklistTotal: checklistMap.get(c.id)?.total ?? 0,
    checklistDone: checklistMap.get(c.id)?.done ?? 0,
    commentCount: commentMap.get(c.id) ?? 0,
    attachmentCount: attachmentMap.get(c.id) ?? 0,
  }));
}

/** Full card detail: checklists with items, comments with authors, attachments. */
export async function cardDetail(cardId: string) {
  const db = getDb();
  const rows = await db.select().from(cards).where(eq(cards.id, cardId)).limit(1);
  const card = rows[0];
  if (!card) return null;

  const [base] = await decorateCards([card]);
  const checklistRows = await db
    .select()
    .from(checklists)
    .where(eq(checklists.cardId, cardId))
    .orderBy(asc(checklists.position));

  const checklistItemsRows = checklistRows.length
    ? await db
        .select()
        .from(checklistItems)
        .where(inArray(checklistItems.checklistId, checklistRows.map((c) => c.id)))
        .orderBy(asc(checklistItems.position))
    : [];

  const commentRows = await db
    .select({
      comment: comments,
      user: { id: users.id, login: users.login, firstName: users.firstName, lastName: users.lastName, avatarPath: users.avatarPath },
    })
    .from(comments)
    .innerJoin(users, eq(comments.userId, users.id))
    .where(eq(comments.cardId, cardId))
    .orderBy(asc(comments.createdAt));

  const attachmentRows = await db
    .select()
    .from(attachments)
    .where(eq(attachments.cardId, cardId))
    .orderBy(asc(attachments.createdAt));

  const boardRows = await db.select().from(boards).where(eq(boards.id, card.boardId)).limit(1);
  const columnRows = await db.select().from(boardColumns).where(eq(boardColumns.id, card.columnId)).limit(1);

  return {
    ...base,
    createdById: card.createdById,
    boardName: boardRows[0]?.name ?? "",
    columnName: columnRows[0]?.name ?? "",
    checklists: checklistRows.map((cl) => ({
      id: cl.id,
      title: cl.title,
      position: cl.position,
      items: checklistItemsRows
        .filter((i) => i.checklistId === cl.id)
        .map((i) => ({ id: i.id, text: i.text, done: i.done, position: i.position })),
    })),
    comments: commentRows.map((r) => ({
      id: r.comment.id,
      body: r.comment.body,
      createdAt: r.comment.createdAt.toISOString(),
      updatedAt: r.comment.updatedAt.toISOString(),
      user: {
        id: r.user.id,
        name: `${r.user.firstName} ${r.user.lastName}`.trim() || r.user.login,
        login: r.user.login,
        avatarPath: r.user.avatarPath,
      },
    })),
    attachments: attachmentRows.map((a) => ({
      id: a.id,
      fileName: a.fileName,
      mimeType: a.mimeType,
      size: a.size,
      createdAt: a.createdAt.toISOString(),
      url: `/api/files/attachments/${a.storedName}`,
    })),
  };
}

/** Recomputes positions of cards inside a column (0..n). */
export async function normalizeColumnPositions(columnId: string) {
  const db = getDb();
  const rows = await db
    .select({ id: cards.id })
    .from(cards)
    .where(and(eq(cards.columnId, columnId), sql`${cards.archivedAt} is null`))
    .orderBy(asc(cards.position), asc(cards.createdAt));
  for (let i = 0; i < rows.length; i++) {
    await db.update(cards).set({ position: i }).where(eq(cards.id, rows[i].id));
  }
}
