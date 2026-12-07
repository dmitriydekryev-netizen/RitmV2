import { runDueChecks, runDeadlineChecks } from "./scheduler";

/**
 * Opportunistic background checks for serverless environments.
 *
 * Vercel Hobby allows cron jobs at most once per day, so between scheduled
 * cron runs monitoring checks are kicked by ordinary traffic to the app
 * (throttled to at most once per minute per instance). Fire-and-forget:
 * never blocks or fails a request. No-op outside Vercel, where the interval
 * scheduler (startScheduler) already covers this.
 */
let lastKick = 0;
const THROTTLE_MS = 60_000;

export function kickBackgroundChecks(): void {
  if (!process.env.VERCEL) return;
  const now = Date.now();
  if (now - lastKick < THROTTLE_MS) return;
  lastKick = now;
  void (async () => {
    try {
      await runDueChecks();
      await runDeadlineChecks();
    } catch (err) {
      console.error("[monitoring] opportunistic checks failed:", err);
    }
  })();
}
