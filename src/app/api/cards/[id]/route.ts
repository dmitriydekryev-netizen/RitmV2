import { z } from "zod";
import { and, eq, isNull, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { cardAssignees, cardLabels, cards, comments, notifications } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity, notify } from "@/server/services/activity";
import { cardDetail, decorateCards } from "@/server/services/cards";

const patchSchema = z.object({
  title: z.string().trim().min(1).max(240).optional(),
  description: z.string().trim().max(20000).optional(),
  priority: z.enum(["low", "medium", "high", "critical"]).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  startDate: z.string().datetime().nullable().optional(),
  completed: z.boolean().optional(),
  assigneeIds: z.array(z.string().uuid()).optional(),
  labelIds: z.array(z.string().uuid()).optional(),
});

export const GET = createHandler({ module: "boards", level: "view" }, async (ctx, params) => {
  const detail = await cardDetail(params.id);
  if (!detail) throw new ApiError(404, "Card not found.");
  return jsonOk({ card: detail });
});

export const PATCH = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  const card = rows[0];
  if (!card) throw new ApiError(404, "Card not found.");

  const update: Partial<typeof cards.$inferInsert> = { updatedAt: new Date() };
  if (body.title !== undefined) update.title = body.title;
  if (body.description !== undefined) update.description = body.description;
  if (body.priority !== undefined) update.priority = body.priority;
  if (body.dueDate !== undefined) update.dueDate = body.dueDate ? new Date(body.dueDate) : null;
  if (body.startDate !== undefined) update.startDate = body.startDate ? new Date(body.startDate) : null;
  if (body.completed !== undefined) {
    update.completedAt = body.completed ? new Date() : null;
    if (body.completed) update.archivedAt = null;
  }

  const [updated] = await db.update(cards).set(update).where(eq(cards.id, card.id)).returning();

  if (body.assigneeIds) {
    await db.delete(cardAssignees).where(eq(cardAssignees.cardId, card.id));
    for (const userId of body.assigneeIds) {
      await db.insert(cardAssignees).values({ cardId: card.id, userId }).onConflictDoNothing();
      if (userId !== ctx.user.id) {
        await notify({
          userId,
          type: "task_assigned",
          title: `Task assigned: ${card.title}`,
          body: `You were added as an assignee.`,
          link: `/boards/${card.boardId}?card=${card.id}`,
        });
      }
    }
  }

  if (body.labelIds) {
    await db.delete(cardLabels).where(eq(cardLabels.cardId, card.id));
    for (const labelId of body.labelIds) {
      await db.insert(cardLabels).values({ cardId: card.id, labelId }).onConflictDoNothing();
    }
  }

  // Completion transition notification to assignees
  if (body.completed !== undefined && body.completed !== !!card.completedAt) {
    const assignees = await db
      .select({ userId: cardAssignees.userId })
      .from(cardAssignees)
      .where(eq(cardAssignees.cardId, card.id));
    for (const a of assignees) {
      if (a.userId === ctx.user.id) continue;
      await notify({
        userId: a.userId,
        type: "task_status",
        title: `Task ${body.completed ? "completed" : "reopened"}: ${card.title}`,
        link: `/boards/${card.boardId}?card=${card.id}`,
      });
    }
  }

  await recordActivity({
    userId: ctx.user.id,
    action: "card.updated",
    entityType: "card",
    entityId: card.id,
    entityName: updated.title,
    meta: Object.fromEntries(
      Object.entries(body).filter(([, v]) => v !== undefined)
    ) as Record<string, unknown>,
    ip: ctx.ip,
  });

  const [dto] = await decorateCards([updated]);
  return jsonOk({ card: dto });
});

export const DELETE = createHandler({ module: "boards", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(cards).where(eq(cards.id, params.id)).limit(1);
  const card = rows[0];
  if (!card) throw new ApiError(404, "Card not found.");

  await db.delete(cards).where(eq(cards.id, card.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "card.deleted",
    entityType: "card",
    entityId: card.id,
    entityName: card.title,
    ip: ctx.ip,
  });
  return jsonOk({ deleted: card.id });
});
