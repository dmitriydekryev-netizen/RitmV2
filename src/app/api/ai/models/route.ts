import { createHandler, jsonOk } from "@/server/api-route";
import { getAiConfig, listAiModels, pickModel } from "@/server/services/ai";

export const GET = createHandler({}, async () => {
  const cfg = await getAiConfig();
  const models = await listAiModels();
  return jsonOk({
    configured: !!cfg.apiKey,
    provider: cfg.provider,
    source: cfg.source,
    current: pickModel(models, cfg.model),
    models,
  });
});
