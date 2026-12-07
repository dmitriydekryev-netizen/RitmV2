/**
 * Next.js instrumentation hook — starts the Home Ritm background
 * scheduler (site monitoring + deadline watcher) with the server process.
 */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startScheduler } = await import("@/server/monitoring/scheduler");
    startScheduler();
  }
}
