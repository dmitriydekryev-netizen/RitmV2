import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { incidents, siteMonitors } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { recordActivity } from "@/server/services/activity";
import { assertSafeUrl, assertSafeHostname, SsrfError } from "@/server/monitoring/ssrf";

const patchSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  url: z.string().trim().url().max(2048).optional(),
  description: z.string().trim().max(2000).optional(),
  intervalSec: z.number().int().min(60).max(86400).optional(),
  expectedStatus: z.number().int().min(100).max(599).optional(),
  checkSsl: z.boolean().optional(),
  notifyOnDown: z.boolean().optional(),
  notifyOnUp: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export const GET = createHandler({ module: "monitoring", level: "view" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(siteMonitors).where(eq(siteMonitors.id, params.id)).limit(1);
  const monitor = rows[0];
  if (!monitor) throw new ApiError(404, "Monitor not found.");

  const incidentRows = await db
    .select()
    .from(incidents)
    .where(eq(incidents.monitorId, monitor.id))
    .orderBy(sql`${incidents.startedAt} desc`)
    .limit(20);

  return jsonOk({
    monitor,
    incidents: incidentRows.map((i) => ({
      id: i.id,
      startedAt: i.startedAt.toISOString(),
      endedAt: i.endedAt?.toISOString() ?? null,
      reason: i.reason,
      durationSec: i.endedAt
        ? Math.round((i.endedAt.getTime() - i.startedAt.getTime()) / 1000)
        : Math.round((Date.now() - i.startedAt.getTime()) / 1000),
    })),
  });
});

export const PATCH = createHandler({ module: "monitoring", level: "manage" }, async (ctx, params) => {
  const body = patchSchema.parse(await ctx.req.json());
  const db = getDb();
  const rows = await db.select().from(siteMonitors).where(eq(siteMonitors.id, params.id)).limit(1);
  const monitor = rows[0];
  if (!monitor) throw new ApiError(404, "Monitor not found.");

  if (body.url) {
    try {
      const url = assertSafeUrl(body.url);
      await assertSafeHostname(url.hostname);
    } catch (err) {
      if (err instanceof SsrfError) throw new ApiError(422, `URL not allowed: ${err.message}`);
      throw err;
    }
  }

  const update: Partial<typeof siteMonitors.$inferInsert> = { updatedAt: new Date() };
  if (body.name !== undefined) update.name = body.name;
  if (body.url !== undefined) update.url = body.url;
  if (body.description !== undefined) update.description = body.description;
  if (body.intervalSec !== undefined) update.intervalSec = body.intervalSec;
  if (body.expectedStatus !== undefined) update.expectedStatus = body.expectedStatus;
  if (body.checkSsl !== undefined) update.checkSsl = body.checkSsl;
  if (body.notifyOnDown !== undefined) update.notifyOnDown = body.notifyOnDown;
  if (body.notifyOnUp !== undefined) update.notifyOnUp = body.notifyOnUp;
  if (body.enabled !== undefined) {
    update.enabled = body.enabled;
    if (body.enabled) update.nextCheckAt = new Date();
  }

  const [updated] = await db.update(siteMonitors).set(update).where(eq(siteMonitors.id, monitor.id)).returning();

  await recordActivity({
    userId: ctx.user.id,
    action: "monitor.updated",
    entityType: "monitor",
    entityId: monitor.id,
    entityName: updated.name,
    meta: body as Record<string, unknown>,
    ip: ctx.ip,
  });

  return jsonOk({ monitor: updated });
});

export const DELETE = createHandler({ module: "monitoring", level: "manage" }, async (ctx, params) => {
  const db = getDb();
  const rows = await db.select().from(siteMonitors).where(eq(siteMonitors.id, params.id)).limit(1);
  const monitor = rows[0];
  if (!monitor) throw new ApiError(404, "Monitor not found.");

  await db.delete(siteMonitors).where(eq(siteMonitors.id, monitor.id));

  await recordActivity({
    userId: ctx.user.id,
    action: "monitor.deleted",
    entityType: "monitor",
    entityId: monitor.id,
    entityName: monitor.name,
    ip: ctx.ip,
  });
  return jsonOk({ deleted: monitor.id });
});
