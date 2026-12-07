/**
 * Shared notification/activity helpers used by the monitoring engine
 * (kept separate to avoid import cycles with service modules).
 */
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { activityEvents, users, userSettings } from "@/server/db/schema";

export async function recordActivity(input: {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  entityName?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}) {
  const db = getDb();
  try {
    await db.insert(activityEvents).values({
      userId: input.userId ?? null,
      action: input.action,
      entityType: input.entityType ?? "system",
      entityId: input.entityId ?? null,
      entityName: input.entityName ?? null,
      meta: input.meta ?? null,
      ip: input.ip ?? null,
    });
  } catch (err) {
    console.error("[activity] failed to record:", err);
  }
}

export async function sendTelegram(userId: string, text: string) {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  if (!token) return;
  try {
    const db = getDb();
    const rows = await db.select({ chatId: users.telegramChatId }).from(users).where(eq(users.id, userId));
    const chatId = rows[0]?.chatId || process.env.TELEGRAM_CHAT_ID;
    if (!chatId) return;
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8000),
    });
  } catch (err) {
    console.error("[telegram] delivery failed:", (err as Error).message);
  }
}

export async function getUserNotificationSettings(userId: string) {
  const db = getDb();
  const rows = await db.select().from(userSettings).where(eq(userSettings.userId, userId));
  return rows[0] ?? null;
}
