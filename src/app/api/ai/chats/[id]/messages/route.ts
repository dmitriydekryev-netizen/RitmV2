import { z } from "zod";
import { and, asc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { aiChats, aiMessages } from "@/server/db/schema";
import { createHandler, ApiError } from "@/server/api-route";
import { getAiConfig, runAssistantStream, pickModel, listAiModels } from "@/server/services/ai";

const schema = z.object({
  content: z.string().min(1).max(8000),
  model: z.string().max(120).optional(),
});

/** POST: send a message and stream the assistant reply as NDJSON events. */
export const POST = createHandler({}, async (ctx, params) => {
  const body = schema.parse(await ctx.req.json());
  const db = getDb();
  const [chat] = await db
    .select()
    .from(aiChats)
    .where(and(eq(aiChats.id, params.id), eq(aiChats.userId, ctx.user.id)))
    .limit(1);
  if (!chat) throw new ApiError(404, "Чат не найден");

  const historyRows = await db
    .select()
    .from(aiMessages)
    .where(eq(aiMessages.chatId, chat.id))
    .orderBy(asc(aiMessages.createdAt));

  await db.insert(aiMessages).values({ chatId: chat.id, role: "user", content: body.content });
  if (historyRows.length === 0) {
    await db
      .update(aiChats)
      .set({ title: body.content.slice(0, 60), updatedAt: new Date() })
      .where(eq(aiChats.id, chat.id));
  } else {
    await db.update(aiChats).set({ updatedAt: new Date() }).where(eq(aiChats.id, chat.id));
  }

  const history = historyRows
    .filter((m) => m.role === "user" || m.role === "assistant")
    .slice(-24)
    .map((m) => ({ role: m.role as "user" | "assistant", content: m.content }));

  const cfg = await getAiConfig();
  const model = body.model || chat.model || pickModel(await listAiModels(), cfg.model);
  const mode = chat.mode === "agent" ? "agent" : "chat";

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (obj: unknown) => controller.enqueue(encoder.encode(`${JSON.stringify(obj)}\n`));
      try {
        const result = await runAssistantStream({
          user: ctx.user,
          mode,
          model,
          history,
          onEvent: send,
        });
        if (result.content) {
          await db.insert(aiMessages).values({
            chatId: chat.id,
            role: "assistant",
            content: result.content,
            toolName: result.tools.length ? result.tools.map((t) => t.name).join(",") : null,
          });
        }
        for (const tool of result.tools) {
          await db.insert(aiMessages).values({
            chatId: chat.id,
            role: "tool",
            content: tool.summary,
            toolName: tool.name,
          });
        }
      } catch (err) {
        send({ t: "error", message: err instanceof Error ? err.message : "Assistant failed" });
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      "content-type": "application/x-ndjson; charset=utf-8",
      "cache-control": "no-store",
    },
  });
});
