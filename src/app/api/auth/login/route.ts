import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { users } from "@/server/db/schema";
import { verifyPassword } from "@/server/auth/password";
import { createSession, getClientMeta } from "@/server/auth/session";
import { checkLoginRate, recordLoginAttempt } from "@/server/auth/rate-limit";
import { recordActivity } from "@/server/services/activity";
import { handleApiError, assertMutationAllowed, jsonError, jsonOk } from "@/server/api-helpers";

const loginSchema = z.object({
  login: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(256),
});

export async function POST(req: Request) {
  try {
    await assertMutationAllowed(req);
    const body = loginSchema.parse(await req.json());
    const { ip, userAgent } = await getClientMeta();

    const rate = await checkLoginRate(body.login, ip);
    if (rate.locked) {
      await recordLoginAttempt(body.login, ip, false);
      return jsonError(
        `Too many failed attempts. Try again in ${Math.ceil(rate.retryAfterSec / 60)} minute(s).`,
        429,
        { retryAfterSec: rate.retryAfterSec }
      );
    }

    const db = getDb();
    const rows = await db.select().from(users).where(eq(users.login, body.login.toLowerCase())).limit(1);
    const user = rows[0];

    // Constant-ish response for unknown logins: still run a dummy verify.
    const hash = user?.passwordHash ?? "$2a$12$C6UzMDM.H6dfI/f/IKcEeO7ZBlOZ9pXKcpG5CBsK5tWqKpG5CBsK5";
    const valid = await verifyPassword(body.password, hash) && !!user;

    if (!valid || !user) {
      await recordLoginAttempt(body.login, ip, false);
      return jsonError("Invalid login or password.", 401);
    }
    if (user.status === "blocked") {
      await recordLoginAttempt(body.login, ip, false);
      return jsonError("This account has been blocked. Contact an administrator.", 403);
    }
    if (user.status === "invited") {
      await recordLoginAttempt(body.login, ip, false);
      return jsonError("This invitation has not been accepted yet.", 403);
    }

    await recordLoginAttempt(body.login, ip, true);
    await createSession(user.id, ip, userAgent);
    await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
    await recordActivity({
      userId: user.id,
      action: "auth.login",
      entityType: "user",
      entityId: user.id,
      entityName: user.login,
      ip,
    });

    return jsonOk({
      user: {
        id: user.id,
        login: user.login,
        firstName: user.firstName,
        lastName: user.lastName,
        role: user.role,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
