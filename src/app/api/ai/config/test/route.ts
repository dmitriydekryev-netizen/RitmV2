import { getAiConfig, listAiModels } from "@/server/services/ai";
import { createHandler, jsonOk, ApiError } from "@/server/api-route";
import { can } from "@/server/auth/guard";

/** GET: test the AI provider connection (admins only). */
export const GET = createHandler({}, async (ctx) => {
  if (!(await can(ctx.user, "settings", "manage"))) throw new ApiError(403, "Требуются права администратора");
  const cfg = await getAiConfig();
  if (!cfg.apiKey) return jsonOk({ ok: false, message: "API-ключ не задан", models: [] });
  const models = await listAiModels();
  return jsonOk({
    ok: models.length > 0,
    message: models.length
      ? `Соединение установлено (${cfg.baseUrl}), доступно моделей: ${models.length}`
      : `Не удалось получить список моделей с ${cfg.baseUrl} — проверьте ключ`,
    models,
  });
});
