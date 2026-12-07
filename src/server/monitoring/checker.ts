/**
 * Site monitoring engine — HTTP availability, response time, DNS and
 * SSL certificate checks. Invoked by the background scheduler or manually.
 */
import { connect as tlsConnect, type PeerCertificate } from "node:tls";
import { and, desc, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import {
  incidents,
  notifications,
  siteChecks,
  siteMonitors,
  users,
  userSettings,
  type SiteMonitor,
} from "@/server/db/schema";
import { safeFetch, assertSafeUrl, assertSafeHostname, SsrfError } from "./ssrf";
import { recordActivity, sendTelegram } from "@/server/services/notifications-ext";

export interface SslInfo {
  valid: boolean;
  expiresAt: Date | null;
  issuer: string | null;
  daysLeft: number | null;
  error: string | null;
}

export function checkSslCertificate(hostname: string, port = 443, timeoutMs = 8000): Promise<SslInfo> {
  return new Promise((resolve) => {
    const socket = tlsConnect(
      {
        host: hostname,
        port,
        servername: hostname,
        timeout: timeoutMs,
        rejectUnauthorized: false, // we inspect the chain manually to report expiry
      },
      () => {
        const cert = socket.getPeerCertificate() as PeerCertificate;
        socket.end();
        const validTo = cert.valid_to ? new Date(cert.valid_to) : null;
        const daysLeft = validTo ? Math.floor((validTo.getTime() - Date.now()) / 86_400_000) : null;
        const authorized = socket.authorized;
        resolve({
          valid: authorized === true && (daysLeft == null || daysLeft > 0),
          expiresAt: validTo,
          issuer: cert.issuer ? (cert.issuer.O ?? cert.issuer.CN ?? null) : null,
          daysLeft,
          error: authorized ? null : ((socket as unknown as { authorizationError?: Error }).authorizationError?.message ?? "Certificate not trusted."),
        });
      }
    );
    socket.on("timeout", () => {
      socket.destroy();
      resolve({ valid: false, expiresAt: null, issuer: null, daysLeft: null, error: "SSL check timed out." });
    });
    socket.on("error", (err) => {
      resolve({ valid: false, expiresAt: null, issuer: null, daysLeft: null, error: err.message });
    });
  });
}

export interface CheckOutcome {
  ok: boolean;
  statusCode: number | null;
  responseMs: number;
  error: string | null;
  dnsOk: boolean;
  sslOk: boolean | null;
  sslDaysLeft: number | null;
  sslExpiresAt: Date | null;
  sslIssuer: string | null;
}

export async function runMonitorCheck(monitor: SiteMonitor): Promise<CheckOutcome> {
  const started = Date.now();
  let ssl: SslInfo | null = null;
  try {
    assertSafeUrl(monitor.url);
    const url = new URL(monitor.url);
    if (monitor.checkSsl && url.protocol === "https:") {
      ssl = await checkSslCertificate(url.hostname, Number(url.port) || 443);
    }
  } catch (err) {
    const message = err instanceof SsrfError ? err.message : (err as Error).message;
    return {
      ok: false,
      statusCode: null,
      responseMs: Date.now() - started,
      error: message,
      dnsOk: false,
      sslOk: null,
      sslDaysLeft: null,
      sslExpiresAt: null,
      sslIssuer: null,
    };
  }

  const result = await safeFetch(monitor.url, {
    timeoutMs: 10_000,
    expectedStatus: monitor.expectedStatus,
  });

  return {
    ok: result.ok && (!ssl || ssl.valid || ssl.daysLeft == null ? result.ok : result.ok),
    statusCode: result.status,
    responseMs: result.responseMs,
    error: result.error,
    dnsOk: result.dnsOk,
    sslOk: ssl ? ssl.valid : null,
    sslDaysLeft: ssl ? ssl.daysLeft : null,
    sslExpiresAt: ssl ? ssl.expiresAt : null,
    sslIssuer: ssl ? ssl.issuer : null,
  };
}

/** Runs a check, persists results and emits notifications on status transitions. */
export async function processMonitor(monitor: SiteMonitor): Promise<void> {
  const db = getDb();
  const outcome = await runMonitorCheck(monitor);
  const now = new Date();

  await db.insert(siteChecks).values({
    monitorId: monitor.id,
    ok: outcome.ok,
    statusCode: outcome.statusCode,
    responseMs: outcome.responseMs,
    dnsOk: outcome.dnsOk,
    sslOk: outcome.sslOk,
    sslDaysLeft: outcome.sslDaysLeft,
    error: outcome.error,
    checkedAt: now,
  });

  const wasUp = monitor.status === "up";
  const wasDown = monitor.status === "down";
  const newStatus = outcome.ok ? "up" : "down";

  const update: Partial<typeof siteMonitors.$inferInsert> = {
    status: newStatus,
    lastCheckAt: now,
    lastResponseMs: outcome.responseMs,
    lastStatusCode: outcome.statusCode,
    lastError: outcome.error,
    totalChecks: monitor.totalChecks + 1,
    totalFailures: monitor.totalFailures + (outcome.ok ? 0 : 1),
    nextCheckAt: new Date(now.getTime() + monitor.intervalSec * 1000),
    updatedAt: now,
  };
  if (outcome.sslExpiresAt) {
    update.sslExpiresAt = outcome.sslExpiresAt;
    update.sslIssuer = outcome.sslIssuer;
    update.sslValid = outcome.sslOk;
  }

  if (outcome.ok) {
    update.consecutiveFailures = 0;
    update.downtimeStartedAt = null;
  } else {
    update.consecutiveFailures = monitor.consecutiveFailures + 1;
    if (!wasDown) update.downtimeStartedAt = now;
  }

  await db.update(siteMonitors).set(update).where(eq(siteMonitors.id, monitor.id));

  // ---- Status transitions → incidents + notifications ----
  if (!outcome.ok && !wasDown && monitor.status !== "unknown") {
    await db.insert(incidents).values({ monitorId: monitor.id, startedAt: now, reason: outcome.error ?? "Site is unreachable." });
    if (monitor.notifyOnDown) {
      await notifyMonitorEvent(monitor, "site_down", `Site is down: ${monitor.name}`, outcome.error ?? "Unreachable.");
    }
    await recordActivity({
      userId: null,
      action: "monitor.down",
      entityType: "monitor",
      entityId: monitor.id,
      entityName: monitor.name,
      meta: { error: outcome.error },
    });
  } else if (!outcome.ok && !wasDown && monitor.status === "unknown") {
    // first-ever check failed: treat as incident start
    await db.insert(incidents).values({ monitorId: monitor.id, startedAt: now, reason: outcome.error ?? "Site is unreachable." });
    if (monitor.notifyOnDown) {
      await notifyMonitorEvent(monitor, "site_down", `Site is down: ${monitor.name}`, outcome.error ?? "Unreachable.");
    }
  } else if (outcome.ok && wasDown) {
    await db
      .update(incidents)
      .set({ endedAt: now })
      .where(and(eq(incidents.monitorId, monitor.id), sql`${incidents.endedAt} is null`));
    if (monitor.notifyOnUp) {
      const duration = monitor.downtimeStartedAt
        ? Math.max(0, Math.round((now.getTime() - monitor.downtimeStartedAt.getTime()) / 1000))
        : null;
      await notifyMonitorEvent(
        monitor,
        "site_up",
        `Site is back online: ${monitor.name}`,
        duration != null ? `Downtime lasted ${formatDuration(duration)}.` : "Availability restored."
      );
    }
    await recordActivity({
      userId: null,
      action: "monitor.up",
      entityType: "monitor",
      entityId: monitor.id,
      entityName: monitor.name,
    });
  }

  // SSL expiry warnings
  if (outcome.sslDaysLeft != null && outcome.sslDaysLeft <= 14 && outcome.ok) {
    const recent = await db
      .select({ id: notifications.id })
      .from(notifications)
      .where(
        and(
          eq(notifications.type, "system"),
          eq(notifications.meta, { kind: "ssl_expiry", monitorId: monitor.id } as never),
          gte(notifications.createdAt, new Date(Date.now() - 7 * 86_400_000))
        )
      )
      .limit(1);
    if (recent.length === 0) {
      await notifyMonitorEvent(
        monitor,
        "system",
        `SSL certificate expires soon: ${monitor.name}`,
        `Certificate expires in ${outcome.sslDaysLeft} day(s).`
      );
    }
  }
}

function formatDuration(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
}

async function notifyMonitorEvent(
  monitor: SiteMonitor,
  type: "site_down" | "site_up" | "system",
  title: string,
  body: string
) {
  const db = getDb();
  const admins = await db
    .select({ id: users.id, chat: users.telegramChatId })
    .from(users)
    .where(sql`${users.role} in ('super_admin','admin','manager') and ${users.status} = 'active'`);
  for (const a of admins) {
    const settingsRows = await db.select().from(userSettings).where(eq(userSettings.userId, a.id));
    const s = settingsRows[0];
    if (s) {
      if (type === "site_down" && !s.notifySiteDown) continue;
      if (type === "site_up" && !s.notifySiteUp) continue;
    }
    await db.insert(notifications).values({
      userId: a.id,
      type,
      title,
      body,
      link: `/monitoring/${monitor.id}`,
      meta: { monitorId: monitor.id },
    });
    if (s?.telegramNotifications) {
      await sendTelegram(a.id, `${title}\n${body}`);
    }
  }
}

export async function getMonitorStats(monitorId: string, sinceHours: number) {
  const db = getDb();
  const since = new Date(Date.now() - sinceHours * 3600_000);
  const rows = await db
    .select()
    .from(siteChecks)
    .where(and(eq(siteChecks.monitorId, monitorId), gte(siteChecks.checkedAt, since)))
    .orderBy(siteChecks.checkedAt);
  const total = rows.length;
  const up = rows.filter((r) => r.ok).length;
  const uptime = total > 0 ? (up / total) * 100 : null;
  const avgResponse = total > 0 ? Math.round(rows.reduce((s, r) => s + (r.responseMs ?? 0), 0) / total) : null;
  return { checks: rows, total, up, uptime, avgResponse };
}

export async function getRecentChecks(monitorId: string, limit = 100) {
  const db = getDb();
  return db
    .select()
    .from(siteChecks)
    .where(eq(siteChecks.monitorId, monitorId))
    .orderBy(desc(siteChecks.checkedAt))
    .limit(limit);
}
