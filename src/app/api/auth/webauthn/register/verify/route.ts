import { z } from "zod";
import { verifyRegistrationResponse } from "@simplewebauthn/server";
import { getDb } from "@/server/db";
import { webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { getRpConfig, takeChallenge, bytesToBase64Url } from "@/server/auth/webauthn";

const schema = z.object({
  response: z.any(),
  deviceName: z.string().max(80).optional(),
});

export const POST = createHandler({}, async (ctx) => {
  const body = schema.parse(await ctx.req.json());
  const challenge = await takeChallenge();
  if (!challenge) throw new ApiError(400, "Biometric challenge expired — try again.");
  const { rpID, origin } = getRpConfig(ctx.req);

  const verification = await verifyRegistrationResponse({
    response: body.response,
    expectedChallenge: challenge,
    expectedOrigin: origin,
    expectedRPID: rpID,
    requireUserVerification: true,
  });
  if (!verification.verified || !verification.registrationInfo) {
    throw new ApiError(400, "Biometric verification failed.");
  }
  const cred = verification.registrationInfo.credential;
  const db = getDb();
  await db.insert(webauthnCredentials).values({
    userId: ctx.user.id,
    credentialId: cred.id,
    publicKey: bytesToBase64Url(cred.publicKey),
    counter: cred.counter ?? 0,
    deviceName: body.deviceName?.trim() || "Face ID / Touch ID",
    transports: (body.response?.response?.transports ?? []).join(",") || null,
  });
  return jsonOk({ registered: true });
});
