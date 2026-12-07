import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { aiChats, aiMessages } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";

const patchSchema = z.object({
  title: z.string().min(1).max(120).optional(),
  mode: z.enum(["chat", "agent"]).optional(),
  model: z.string().max(120).optional(),
});

async function ownChat(userId: string, id: string) {
  const db = getDb();
  const [chat] = await db
    .select()
    .from(aiChats)
    .where(and(eq(aiChats.id, id), eq(aiChats.userId, userId)))
    .limit(1);
  return chat ?? null;
}

export const GET = createHandler({}, async (ctx, params) => {
  const chat = await ownChat(ctx.user.id, params.id);
  if (!chat) throw new ApiError(404, "Чат не найден");
  const db = getDb();
  const rows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.chatId, chat.id))
    .orderBy(asc(aiMessages.createdAt));
  return jsonOk({
    chat: {
      id: chat.id,
      title: chat.title,
      mode: chat.mode,
      model: chat.model,
      createdAt: chat.createdAt.toISOString(),
      updatedAt: chat.updatedAt.toISOString(),
    },
    messages: rows.map((m) => ({
      id: m.id,
      role: m.role,
      content: m.content,
      toolName: m.toolName,
      createdAt: m.createdAt.toISOString(),
    })),
  });
});

export const PATCH = createHandler({}, async (ctx, params) => {
  const chat = await ownChat(ctx.user.id, params.id);
  if (!chat) throw new ApiError(404, "Чат не найден");
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const [row] = await db
    .update(aiChats)
    .set({
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.mode !== undefined ? { mode: body.mode } : {}),
      ...(body.model !== undefined ? { model: body.model } : {}),
      updatedAt: new Date(),
    })
    .where(eq(aiChats.id, chat.id))
    .returning();
  return jsonOk({ chat: { id: row.id, title: row.title, mode: row.mode, model: row.model } });
});

export const DELETE = createHandler({}, async (ctx, params) => {
  const chat = await ownChat(ctx.user.id, params.id);
  if (!chat) throw new ApiError(404, "Чат не найден");
  const db = getDb();
  await db.delete(aiChats).where(eq(aiChats.id, chat.id));
  return jsonOk({ deleted: true });
});
