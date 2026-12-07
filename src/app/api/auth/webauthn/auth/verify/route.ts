import { z } from "zod";
import { eq } from "drizzle-orm";
import { verifyAuthenticationResponse } from "@simplewebauthn/server";
import { getDb } from "@/server/db";
import { users, webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { createSession, getClientMeta } from "@/server/auth/session";
import { recordActivity } from "@/server/services/activity";
import { getRpConfig, takeChallenge, base64UrlToBytes } from "@/server/auth/webauthn";

const schema = z.object({ response: z.any() });

export const POST = createHandler({ public: true, skipCsrf: true }, async (ctx) => {
  const body = schema.parse(await ctx.req.json());
  const challenge = await takeChallenge();
  if (!challenge) throw new ApiError(400, "Biometric challenge expired — try again.");
  const { rpID, origin } = getRpConfig(ctx.req);

  const credId: string | undefined = body.response?.id;
  if (!credId) throw new ApiError(400, "Missing biometric credential.");
  const db = getDb();
  const [stored] = await db.select().from(webauthnCredentials).where(eq(webauthnCredentials.credentialId, credId));
  if (!stored) throw new ApiError(401, "Unknown biometric credential.");

  const [user] = await db.select().from(users).where(eq(users.id, stored.userId)).limit(1);
  if (!user) throw new ApiError(401, "Account not found.");
  if (user.status === "blocked") throw new ApiError(403, "This account has been blocked.");

  const verification = await verifyAuthenticationResponse({
    response: body.response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    credential: {
      id: stored.credentialId,
      publicKey: base64UrlToBytes(stored.publicKey),
      counter: stored.counter,
      transports: (stored.transports?.split(",") ?? []) as AuthenticatorTransport[],
    },
    requireUserVerification: true,
  });
  if (!verification.verified) throw new ApiError(401, "Biometric verification failed.");

  await db
    .update(webauthnCredentials)
    .set({ counter: verification.authenticationInfo.newCounter, lastUsedAt: new Date() })
    .where(eq(webauthnCredentials.id, stored.id));

  const { ip, userAgent } = await getClientMeta();
  await createSession(user.id, ip, userAgent);
  await db.update(users).set({ lastLoginAt: new Date() }).where(eq(users.id, user.id));
  await recordActivity({
    userId: user.id,
    action: "auth.login",
    entityType: "user",
    entityId: user.id,
    entityName: user.login,
  });
  return jsonOk({ ok: true });
});
