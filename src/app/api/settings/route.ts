import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { appSettings, userSettings, users } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { requireSuperAdmin } from "@/server/auth/guard";
import { recordActivity } from "@/server/services/activity";

const userSettingsSchema = z.object({
  theme: z.enum(["dark", "light"]).optional(),
  language: z.enum(["en", "ru"]).optional(),
  notifyTaskAssigned: z.boolean().optional(),
  notifyTaskComments: z.boolean().optional(),
  notifyDeadlines: z.boolean().optional(),
  notifySiteDown: z.boolean().optional(),
  notifySiteUp: z.boolean().optional(),
  telegramNotifications: z.boolean().optional(),
});

export const GET = createHandler({}, async (ctx) => {
  const db = getDb();
  const rows = await db.select().from(userSettings).where(eq(userSettings.userId, ctx.user.id));
  const settings = rows[0] ?? null;

  // Telegram config presence (admins only see whether it is configured)
  const telegramConfigured = !!process.env.TELEGRAM_BOT_TOKEN;

  return jsonOk({ settings, telegramConfigured });
});

export const PATCH = createHandler({}, async (ctx) => {
  const body = userSettingsSchema.parse(await ctx.req.json());
  const db = getDb();
  const [row] = await db
    .insert(userSettings)
    .values({ userId: ctx.user.id, ...body })
    .onConflictDoUpdate({ target: userSettings.userId, set: { ...body, updatedAt: new Date() } })
    .returning();
  return jsonOk({ settings: row });
});

/** Global application settings — Super Admin only. */
export const PUT = createHandler({}, async (ctx) => {
  requireSuperAdmin(ctx);
  const body = z
    .object({
      defaultMonitorIntervalSec: z.number().int().min(60).max(86400).optional(),
      inviteExpiryDays: z.number().int().min(1).max(90).optional(),
    })
    .parse(await ctx.req.json());
  const db = getDb();
  for (const [key, value] of Object.entries(body)) {
    if (value === undefined) continue;
    await db
      .insert(appSettings)
      .values({ key, value })
      .onConflictDoUpdate({ target: appSettings.key, set: { value, updatedAt: new Date() } });
  }
  await recordActivity({
    userId: ctx.user.id,
    action: "settings.update",
    entityType: "settings",
    entityName: "Application settings",
    meta: body,
    ip: ctx.ip,
  });
  return jsonOk({ updated: Object.keys(body) });
});
