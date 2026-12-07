/**
 * Background scheduler. Runs inside the Next.js server process
 * (started from src/instrumentation.ts) and performs:
 *   1. Site availability checks for due monitors (independent of any browser).
 *   2. Deadline watcher: overdue / due-soon task notifications.
 */
import { and, eq, isNull, lte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { cardAssignees, cards, notifications, siteMonitors } from "@/server/db/schema";
import { processMonitor } from "./checker";

const TICK_MS = 15_000;
const MAX_CONCURRENT_CHECKS = 3;
const DEADLINE_TICK_MS = 5 * 60_000;

let started = false;
let timer: NodeJS.Timeout | null = null;
let deadlineTimer: NodeJS.Timeout | null = null;
let ticking = false;

/** Runs all monitoring checks that are due (batch). Used by the interval
 *  scheduler and by the Vercel Cron endpoint. */
export async function runDueChecks() {
  if (ticking) return;
  ticking = true;
  try {
    const db = getDb();
    const due = await db
      .select()
      .from(siteMonitors)
      .where(and(eq(siteMonitors.enabled, true), lte(siteMonitors.nextCheckAt, new Date())))
      .orderBy(siteMonitors.nextCheckAt)
      .limit(MAX_CONCURRENT_CHECKS * 2);

    const queue = due.slice(0, MAX_CONCURRENT_CHECKS);
    await Promise.all(queue.map((m) => processMonitorSafe(m)));
  } catch (err) {
    console.error("[scheduler] monitoring tick failed:", (err as Error).message);
  } finally {
    ticking = false;
  }
}

async function processMonitorSafe(monitor: Parameters<typeof processMonitor>[0]) {
  try {
    // Claim the slot immediately so the next tick does not double-check it.
    const db = getDb();
    await db
      .update(siteMonitors)
      .set({ nextCheckAt: new Date(Date.now() + monitor.intervalSec * 1000) })
      .where(eq(siteMonitors.id, monitor.id));
    await processMonitor(monitor);
  } catch (err) {
    console.error(`[scheduler] monitor ${monitor.id} failed:`, (err as Error).message);
  }
}

/** Deadline watcher: overdue / due-soon task notifications (batch). */
export async function runDeadlineChecks() {
  try {
    const db = getDb();
    const now = new Date();
    const soon = new Date(now.getTime() + 24 * 3600_000);

    // Overdue cards → notify assignees once per card per day
    const overdue = await db
      .select({
        id: cards.id,
        title: cards.title,
        dueDate: cards.dueDate,
        userId: cardAssignees.userId,
      })
      .from(cards)
      .innerJoin(cardAssignees, eq(cardAssignees.cardId, cards.id))
      .where(
        and(
          isNull(cards.archivedAt),
          isNull(cards.completedAt),
          lte(cards.dueDate, now)
        )
      );

    for (const row of overdue) {
      const existing = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, row.userId),
            eq(notifications.type, "task_overdue"),
            sql`${notifications.meta}->>'cardId' = ${row.id}`,
            sql`${notifications.createdAt} > now() - interval '24 hours'`
          )
        )
        .limit(1);
      if (existing.length === 0) {
        await db.insert(notifications).values({
          userId: row.userId,
          type: "task_overdue",
          title: `Task overdue: ${row.title}`,
          body: `The deadline has passed.`,
          link: `/boards?card=${row.id}`,
          meta: { cardId: row.id },
        });
      }
    }

    // Due soon (within 24h) → notify once
    const dueSoon = await db
      .select({
        id: cards.id,
        title: cards.title,
        dueDate: cards.dueDate,
        userId: cardAssignees.userId,
      })
      .from(cards)
      .innerJoin(cardAssignees, eq(cardAssignees.cardId, cards.id))
      .where(
        and(
          isNull(cards.archivedAt),
          isNull(cards.completedAt),
          lte(cards.dueDate, soon),
          sql`${cards.dueDate} > now()`
        )
      );

    for (const row of dueSoon) {
      const existing = await db
        .select({ id: notifications.id })
        .from(notifications)
        .where(
          and(
            eq(notifications.userId, row.userId),
            eq(notifications.type, "task_due_soon"),
            sql`${notifications.meta}->>'cardId' = ${row.id}`,
            sql`${notifications.createdAt} > now() - interval '24 hours'`
          )
        )
        .limit(1);
      if (existing.length === 0) {
        await db.insert(notifications).values({
          userId: row.userId,
          type: "task_due_soon",
          title: `Deadline approaching: ${row.title}`,
          body: `Due ${row.dueDate?.toLocaleString("en-GB")}.`,
          link: `/boards?card=${row.id}`,
          meta: { cardId: row.id },
        });
      }
    }
  } catch (err) {
    console.error("[scheduler] deadline tick failed:", (err as Error).message);
  }
}

export function startScheduler() {
  if (started) return;
  if (process.env.MONITORING_SCHEDULER_ENABLED === "false") {
    console.log("[scheduler] disabled via MONITORING_SCHEDULER_ENABLED=false");
    return;
  }
  // On Vercel (serverless) intervals die with the lambda — monitoring is
  // driven by Vercel Cron instead (see /api/cron/monitoring + vercel.json).
  if (process.env.VERCEL) {
    console.log("[scheduler] running on Vercel — monitoring is driven by Vercel Cron (/api/cron/monitoring).");
    return;
  }
  started = true;
  console.log("[scheduler] Home Ritm background scheduler started (site monitoring + deadlines).");
  timer = setInterval(() => void runDueChecks(), TICK_MS);
  deadlineTimer = setInterval(() => void runDeadlineChecks(), DEADLINE_TICK_MS);
  void runDueChecks();
  void runDeadlineChecks();
  // Do not keep the process alive just for the scheduler timers.
  timer.unref?.();
  deadlineTimer.unref?.();
}

export function stopScheduler() {
  if (timer) clearInterval(timer);
  if (deadlineTimer) clearInterval(deadlineTimer);
  timer = null;
  deadlineTimer = null;
  started = false;
}


