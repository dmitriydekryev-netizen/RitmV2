import { eq } from "drizzle-orm";
import { generateRegistrationOptions } from "@simplewebauthn/server";
import { getDb } from "@/server/db";
import { webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { getRpConfig, setChallenge, RP_NAME, bytesToBase64Url } from "@/server/auth/webauthn";

export const POST = createHandler({}, async (ctx, _params) => {
  const req = ctx.req;
  const { rpID } = getRpConfig(req);
  const db = getDb();
  const existing = await db
    .select()
    .from(webauthnCredentials)
    .where(eq(webauthnCredentials.userId, ctx.user.id));

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID,
    userName: ctx.user.login,
    userDisplayName: `${ctx.user.firstName} ${ctx.user.lastName}`.trim() || ctx.user.login,
    userID: new TextEncoder().encode(ctx.user.id),
    attestationType: "none",
    excludeCredentials: existing.map((c) => ({
      id: c.credentialId,
      transports: (c.transports?.split(",") ?? []) as AuthenticatorTransport[],
    })),
    authenticatorSelection: {
      residentKey: "preferred",
      userVerification: "preferred",
    },
  });
  await setChallenge(options.challenge);
  return jsonOk({ options, registered: existing.map((c) => ({ id: c.id, deviceName: c.deviceName, createdAt: c.createdAt, lastUsedAt: c.lastUsedAt })) });
});
