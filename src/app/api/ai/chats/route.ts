import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { aiChats } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";

const createSchema = z.object({
  title: z.string().max(120).optional(),
  mode: z.enum(["chat", "agent"]).optional(),
  model: z.string().max(120).optional(),
});

export const GET = createHandler({}, async (ctx) => {
  const db = getDb();
  const rows = await db
    .select()
    .from(aiChats)
    .where(eq(aiChats.userId, ctx.user.id))
    .orderBy(desc(aiChats.updatedAt))
    .limit(50);
  return jsonOk({
    rows: rows.map((r) => ({
      id: r.id,
      title: r.title,
      mode: r.mode,
      model: r.model,
      createdAt: r.createdAt.toISOString(),
      updatedAt: r.updatedAt.toISOString(),
    })),
  });
});

export const POST = createHandler({}, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json().catch(() => ({})));
  const db = getDb();
  const [row] = await db
    .insert(aiChats)
    .values({
      userId: ctx.user.id,
      title: body.title?.trim() || "Новый чат",
      mode: body.mode ?? "chat",
      model: body.model ?? null,
    })
    .returning();
  return jsonOk({ chat: { ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() } });
});
