import { and, eq, gte, sql } from "drizzle-orm";
import { getDb } from "@/server/db";
import { loginAttempts } from "@/server/db/schema";

const MAX_FAILURES = 5;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const LOCK_MS = 15 * 60 * 1000;

export interface RateLimitState {
  locked: boolean;
  failures: number;
  retryAfterSec: number;
}

export async function checkLoginRate(login: string, ip: string): Promise<RateLimitState> {
  const db = getDb();
  const since = new Date(Date.now() - WINDOW_MS);
  const rows = await db
    .select({ success: loginAttempts.success, createdAt: loginAttempts.createdAt })
    .from(loginAttempts)
    .where(
      and(
        eq(loginAttempts.login, login.toLowerCase()),
        eq(loginAttempts.ip, ip),
        gte(loginAttempts.createdAt, since)
      )
    );
  const failures = rows.filter((r) => !r.success).length;
  if (failures >= MAX_FAILURES) {
    const last = rows.filter((r) => !r.success).map((r) => r.createdAt.getTime()).sort((a, b) => b - a)[0];
    const unlockAt = (last ?? Date.now()) + LOCK_MS;
    const retryAfterSec = Math.max(1, Math.ceil((unlockAt - Date.now()) / 1000));
    return { locked: true, failures, retryAfterSec };
  }
  return { locked: false, failures, retryAfterSec: 0 };
}

export async function recordLoginAttempt(login: string, ip: string, success: boolean) {
  const db = getDb();
  await db.insert(loginAttempts).values({ login: login.toLowerCase(), ip, success });
  // opportunistic cleanup of old rows
  await db.delete(loginAttempts).where(sql`${loginAttempts.createdAt} < now() - interval '24 hours'`);
}
