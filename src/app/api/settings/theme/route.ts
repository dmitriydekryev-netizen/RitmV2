import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { userSettings } from "@/server/db/schema";
import { createHandler, jsonOk } from "@/server/api-route";

const schema = z.object({ theme: z.enum(["dark", "light"]) });

export const POST = createHandler({}, async (ctx) => {
  const body = schema.parse(await ctx.req.json());
  const db = getDb();
  await db
    .insert(userSettings)
    .values({ userId: ctx.user.id, theme: body.theme })
    .onConflictDoUpdate({ target: userSettings.userId, set: { theme: body.theme, updatedAt: new Date() } });
  return jsonOk({ theme: body.theme });
});
