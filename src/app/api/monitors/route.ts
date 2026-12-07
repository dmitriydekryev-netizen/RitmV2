import { z } from "zod";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { siteMonitors } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import { assertSafeUrl, assertSafeHostname, SsrfError } from "@/server/monitoring/ssrf";
import type { MonitorDto } from "@/lib/types";

const createSchema = z.object({
  name: z.string().trim().min(1).max(120),
  url: z.string().trim().url().max(2048),
  description: z.string().trim().max(2000).default(""),
  intervalSec: z
    .number()
    .int()
    .min(60)
    .max(86400)
    .default(300),
  expectedStatus: z.number().int().min(100).max(599).default(200),
  checkSsl: z.boolean().default(true),
  notifyOnDown: z.boolean().default(true),
  notifyOnUp: z.boolean().default(true),
});

function toDto(m: typeof siteMonitors.$inferSelect): MonitorDto {
  return {
    id: m.id,
    name: m.name,
    url: m.url,
    description: m.description,
    intervalSec: m.intervalSec,
    expectedStatus: m.expectedStatus,
    checkSsl: m.checkSsl,
    notifyOnDown: m.notifyOnDown,
    notifyOnUp: m.notifyOnUp,
    status: m.status,
    enabled: m.enabled,
    lastCheckAt: m.lastCheckAt?.toISOString() ?? null,
    lastResponseMs: m.lastResponseMs,
    lastStatusCode: m.lastStatusCode,
    lastError: m.lastError,
    sslExpiresAt: m.sslExpiresAt?.toISOString() ?? null,
    sslIssuer: m.sslIssuer,
    sslValid: m.sslValid,
    consecutiveFailures: m.consecutiveFailures,
    downtimeStartedAt: m.downtimeStartedAt?.toISOString() ?? null,
    totalChecks: m.totalChecks,
    totalFailures: m.totalFailures,
    createdAt: m.createdAt.toISOString(),
    uptimePercent: m.totalChecks > 0 ? ((m.totalChecks - m.totalFailures) / m.totalChecks) * 100 : null,
  };
}

export const GET = createHandler({ module: "monitoring", level: "view" }, async () => {
  const db = getDb();
  const rows = await db.select().from(siteMonitors).orderBy(desc(siteMonitors.createdAt));
  return jsonOk({ monitors: rows.map(toDto) });
});

export const POST = createHandler({ module: "monitoring", level: "manage" }, async (ctx) => {
  const body = createSchema.parse(await ctx.req.json());
  const db = getDb();

  // SSRF validation at creation time (re-validated on every check as well).
  try {
    const url = assertSafeUrl(body.url);
    await assertSafeHostname(url.hostname);
  } catch (err) {
    if (err instanceof SsrfError) throw new ApiError(422, `URL not allowed: ${err.message}`);
    throw err;
  }

  const [monitor] = await db
    .insert(siteMonitors)
    .values({
      name: body.name,
      url: body.url,
      description: body.description,
      intervalSec: body.intervalSec,
      expectedStatus: body.expectedStatus,
      checkSsl: body.checkSsl,
      notifyOnDown: body.notifyOnDown,
      notifyOnUp: body.notifyOnUp,
      createdById: ctx.user.id,
      nextCheckAt: new Date(),
    })
    .returning();

  await recordActivity({
    userId: ctx.user.id,
    action: "monitor.created",
    entityType: "monitor",
    entityId: monitor.id,
    entityName: monitor.name,
    meta: { url: monitor.url },
    ip: ctx.ip,
  });

  return jsonOk({ monitor: toDto(monitor) }, { status: 201 });
});
