import { z } from "zod";
import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { siteChecks, siteMonitors } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { processMonitor } from "@/server/monitoring/checker";

const querySchema = z.object({
  hours: z.coerce.number().int().min(1).max(24 * 90).optional(),
});

/** Check history + aggregate stats for a monitor. */
export const GET = createHandler({ module: "monitoring", level: "view" }, async (ctx, params) => {
  const q = querySchema.parse(Object.fromEntries(ctx.req.nextUrl.searchParams));
  const hours = q.hours ?? 24;
  const since = new Date(Date.now() - hours * 3600_000);
  const db = getDb();

  const monitorRows = await db.select().from(siteMonitors).where(eq(siteMonitors.id, params.id)).limit(1);
  if (monitorRows.length === 0) throw new ApiError(404, "Monitor not found.");

  const checks = await db
    .select()
    .from(siteChecks)
    .where(and(eq(siteChecks.monitorId, params.id), gte(siteChecks.checkedAt, since)))
    .orderBy(siteChecks.checkedAt);

  const total = checks.length;
  const up = checks.filter((c) => c.ok).length;
  const responseTimes = checks.filter((c) => c.responseMs != null).map((c) => c.responseMs as number);
  const avgResponse = responseTimes.length
    ? Math.round(responseTimes.reduce((a, b) => a + b, 0) / responseTimes.length)
    : null;

  const [downtimeAgg] = await db.execute<{ seconds: string | null }>(sql`
    select coalesce(sum(
      extract(epoch from (coalesce(ended_at, now()) - started_at))
    ), 0)::int as seconds
    from incidents
    where monitor_id = ${params.id} and started_at >= ${since}
  `);

  return jsonOk({
    hours,
    stats: {
      total,
      up,
      down: total - up,
      uptimePercent: total > 0 ? (up / total) * 100 : null,
      avgResponseMs: avgResponse,
      downtimeSec: Number(downtimeAgg?.seconds ?? 0),
    },
    checks: checks
      .map((c) => ({
        id: c.id,
        ok: c.ok,
        statusCode: c.statusCode,
        responseMs: c.responseMs,
        dnsOk: c.dnsOk,
        sslOk: c.sslOk,
        sslDaysLeft: c.sslDaysLeft,
        error: c.error,
        checkedAt: c.checkedAt.toISOString(),
      }))
      .reverse(),
  });
});

/** Trigger a manual check right now. */
export const POST = createHandler({ module: "monitoring", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(siteMonitors).where(eq(siteMonitors.id, params.id)).limit(1);
  const monitor = rows[0];
  if (!monitor) throw new ApiError(404, "Monitor not found.");
  await processMonitor(monitor);
  const updated = await db.select().from(siteMonitors).where(eq(siteMonitors.id, monitor.id)).limit(1);
  return jsonOk({ monitor: updated[0] });
});
