import { desc, eq, and, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { activityEvents, notifications, userSettings, users, type Notification } from "@/server/db/schema";

/* ============================ Activity / Audit ============================ */

export interface ActivityInput {
  userId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string | null;
  entityName?: string | null;
  meta?: Record<string, unknown>;
  ip?: string | null;
}

export async function recordActivity(input: ActivityInput) {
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

export async function listActivity(opts: { limit?: number; offset?: number; userId?: string }) {
  const db = getDb();
  const limit = Math.min(opts.limit ?? 50, 200);
  const offset = opts.offset ?? 0;
  const base = db
    .select({
      id: activityEvents.id,
      action: activityEvents.action,
      entityType: activityEvents.entityType,
      entityId: activityEvents.entityId,
      entityName: activityEvents.entityName,
      meta: activityEvents.meta,
      ip: activityEvents.ip,
      createdAt: activityEvents.createdAt,
      user: {
        id: users.id,
        login: users.login,
        firstName: users.firstName,
        lastName: users.lastName,
        role: users.role,
      },
    })
    .from(activityEvents)
    .leftJoin(users, eq(activityEvents.userId, users.id))
    .orderBy(desc(activityEvents.createdAt))
    .limit(limit)
    .offset(offset);

  const rows = opts.userId
    ? await base.where(eq(activityEvents.userId, opts.userId))
    : await base;
  return rows;
}

/* ============================ Notifications ============================ */

export interface NotifyInput {
  userId: string;
  type: Notification["type"];
  title: string;
  body?: string;
  link?: string | null;
  meta?: Record<string, unknown>;
}

export async function notify(input: NotifyInput): Promise<void> {
  const db = getDb();
  try {
    const settingsRows = await db.select().from(userSettings).where(eq(userSettings.userId, input.userId));
    const s = settingsRows[0];
    if (s) {
      const type = input.type;
      const optOut =
        (type === "task_assigned" && !s.notifyTaskAssigned) ||
        ((type === "task_comment" || type === "task_status") && !s.notifyTaskComments) ||
        ((type === "task_due_soon" || type === "task_overdue") && !s.notifyDeadlines) ||
        (type === "site_down" && !s.notifySiteDown) ||
        (type === "site_up" && !s.notifySiteUp);
      if (optOut) return;
    }
    await db.insert(notifications).values({
      userId: input.userId,
      type: input.type,
      title: input.title,
      body: input.body ?? "",
      link: input.link ?? null,
      meta: input.meta ?? null,
    });
    if (s?.telegramNotifications) {
      await sendTelegram(input.userId, `${input.title}${input.body ? `\n${input.body}` : ""}`);
    }
  } catch (err) {
    console.error("[notify] failed:", err);
  }
}

export async function notifyMany(inputs: NotifyInput[]) {
  for (const input of inputs) await notify(input);
}

export async function notifyAdmins(input: Omit<NotifyInput, "userId">) {
  const db = getDb();
  const admins = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`${users.role} in ('super_admin','admin') and ${users.status} = 'active'`);
  for (const a of admins) {
    await notify({ ...input, userId: a.id });
  }
}

/** Telegram delivery — used when a user enabled it and the bot is configured. */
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

export async function listNotifications(userId: string, opts: { limit?: number; offset?: number; unreadOnly?: boolean }) {
  const db = getDb();
  const limit = Math.min(opts.limit ?? 30, 100);
  const where = opts.unreadOnly
    ? and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`)
    : eq(notifications.userId, userId);
  const rows = await db
    .select()
    .from(notifications)
    .where(where)
    .orderBy(desc(notifications.createdAt))
    .limit(limit)
    .offset(opts.offset ?? 0);
  const [{ count }] = await db
    .select({ count: sql<number>`count(*)::int` })
    .from(notifications)
    .where(and(eq(notifications.userId, userId), sql`${notifications.readAt} is null`));
  return { rows, unread: count };
}
