import { z } from "zod";
import { eq } from "drizzle-orm";
import { getDb } from "@/server/db";
import { aiConfig } from "@/server/db/schema";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { can } from "@/server/auth/guard";
import { encryptSecret, getAiConfig, listAiModels } from "@/server/services/ai";

/** GET: masked AI provider status (never returns the key). */
export const GET = createHandler({}, async (ctx) => {
  const cfg = await getAiConfig();
  const admin = await can(ctx.user, "settings", "manage");
  return jsonOk({
    configured: !!cfg.apiKey,
    provider: cfg.provider,
    baseUrl: cfg.baseUrl,
    model: cfg.model,
    source: cfg.source,
    admin,
  });
});

const putSchema = z.object({
  provider: z.string().max(40).optional(),
  baseUrl: z.string().max(300).optional(),
  apiKey: z.string().max(400).optional(),
  model: z.string().max(120).optional(),
});

/** PUT: save provider config (admins only). The key is stored AES-256-GCM encrypted. */
export const PUT = createHandler({}, async (ctx) => {
  if (!(await can(ctx.user, "settings", "manage"))) throw new ApiError(403, "Требуются права администратора");
  const body = putSchema.parse(await ctx.req.json());
  const db = getDb();
  const values = {
    updatedAt: new Date(),
    updatedBy: ctx.user.id,
    ...(body.provider !== undefined ? { provider: body.provider } : {}),
    ...(body.baseUrl !== undefined ? { baseUrl: body.baseUrl } : {}),
    ...(body.model !== undefined ? { model: body.model } : {}),
    ...(body.apiKey !== undefined && body.apiKey !== "" ? { apiKeyEnc: encryptSecret(body.apiKey) } : {}),
  };
  await db
    .insert(aiConfig)
    .values({ id: "default", ...values })
    .onConflictDoUpdate({ target: aiConfig.id, set: values });
  const cfg = await getAiConfig();
  return jsonOk({ saved: true, configured: !!cfg.apiKey, model: cfg.model, baseUrl: cfg.baseUrl });
});

export const PATCH = PUT;
