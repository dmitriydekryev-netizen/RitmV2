import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { cards, cardAssignees, comments, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { notify } from "@/server/services/activity";

export const GET = createHandler({ module: "boards", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db
    .select({
      comment: comments,
      user: {
        id: users.id,
        login: users.login,
        firstName: users.firstName,
        lastName: users.lastName,
        avatarPath: users.avatarPath,
      },
    })
    .from(comments)
    .innerJoin(users, eq(comments.userId, users.id))
    .where(eq(comments.cardId, params.id))
    .orderBy(comments.createdAt);

  return jsonOk({
    comments: rows.map((r) => ({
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
  });
});

export const POST = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = z.object({ body: z.string().trim().min(1).max(8000) }).parse(await ctx.req.json());
  const db = getDb();
  const cardRows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  const card = cardRows[0];
  if (!card) throw new ApiError(404, "Card not found.");

  const [comment] = await db
    .insert(comments)
    .values({ cardId: card.id, userId: ctx.user.id, body: body.body })
    .returning();

  // Notify assignees + card creator about the new comment.
  const targets = await db
    .select({ userId: cardAssignees.userId })
    .from(cardAssignees)
    .where(eq(cardAssignees.cardId, card.id));
  const notified = new Set<string>();
  for (const t of targets) {
    if (t.userId === ctx.user.id || notified.has(t.userId)) continue;
    notified.add(t.userId);
    await notify({
      userId: t.userId,
      type: "task_comment",
      title: `New comment on: ${card.title}`,
      body: body.body.slice(0, 140),
      link: `/boards/${card.boardId}?card=${card.id}`,
    });
  }
  if (card.createdById !== ctx.user.id && !notified.has(card.createdById)) {
    await notify({
      userId: card.createdById,
      type: "task_comment",
      title: `New comment on: ${card.title}`,
      body: body.body.slice(0, 140),
      link: `/boards/${card.boardId}?card=${card.id}`,
    });
  }

  return jsonOk({
    comment: {
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      updatedAt: comment.updatedAt.toISOString(),
      user: {
        id: ctx.user.id,
        name: `${ctx.user.firstName} ${ctx.user.lastName}`.trim() || ctx.user.login,
        login: ctx.user.login,
        avatarPath: ctx.user.avatarPath,
      },
    },
  }, { status: 201 });
});
