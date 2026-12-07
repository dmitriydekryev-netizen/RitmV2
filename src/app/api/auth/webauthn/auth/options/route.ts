import { z } from "zod";
import { eq } from "drizzle-orm";
import { generateAuthenticationOptions } from "@simplewebauthn/server";
import { getDb } from "@/server/db";
import { users, webauthnCredentials } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";
import { getRpConfig, setChallenge } from "@/server/auth/webauthn";

const schema = z.object({ login: z.string().trim().max(64).optional() });

export const POST = createHandler({ public: true, skipCsrf: true }, async (ctx) => {
  const body = schema.parse(await ctx.req.json().catch(() => ({})));
  const { rpID } = getRpConfig(ctx.req);
  const db = getDb();

  let allowCredentials: { id: string; transports?: AuthenticatorTransport[] }[] = [];
  if (body.login) {
    const [user] = await db.select().from(users).where(eq(users.login, body.login.toLowerCase())).limit(1);
    if (user) {
      const creds = await db.select().from(webauthnCredentials).where(eq(webauthnCredentials.userId, user.id));
      allowCredentials = creds.map((c) => ({
        id: c.credentialId,
        transports: (c.transports?.split(",") ?? []) as AuthenticatorTransport[],
      }));
    }
  }

  const options = await generateAuthenticationOptions({
    rpID,
    allowCredentials,
    userVerification: "preferred",
  });
  await setChallenge(options.challenge);
  return jsonOk({ options });
});
