"use client";

import * as React from "react";
import { Bot, KeyRound, PlugZap, Save, Server } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { useLang } from "@/lib/i18n";
import { api } from "@/lib/api";

interface ConfigStatus {
  configured: boolean;
  provider: string;
  baseUrl: string;
  model: string;
  source: string;
  admin: boolean;
}

/** Admin card: connect the platform to the Arena AI API (OpenAI-compatible). */
export function AiConfigCard() {
  const { t } = useLang();
  const toast = useToast();
  const { data, refetch } = useApi<ConfigStatus>("/api/ai/config");
  const [baseUrl, setBaseUrl] = React.useState("");
  const [apiKey, setApiKey] = React.useState("");
  const [model, setModel] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [testing, setTesting] = React.useState(false);
  const [testMsg, setTestMsg] = React.useState("");

  React.useEffect(() => {
    if (data) {
      setBaseUrl(data.baseUrl);
      setModel(data.model);
    }
  }, [data]);

  if (data && !data.admin) return null;

  async function save() {
    setSaving(true);
    try {
      await api.put("/api/ai/config", {
        provider: "arena",
        baseUrl: baseUrl.trim() || "https://api.arena.ai/v1",
        model: model.trim() || "coding-router-preview",
        ...(apiKey.trim() ? { apiKey: apiKey.trim() } : {}),
      });
      setApiKey("");
      toast.success(t("ai.saved"));
      void refetch();
    } catch {
      toast.error(t("common.error"));
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setTesting(true);
    setTestMsg("");
    try {
      const res = await api.get<{ ok: boolean; message: string; models: string[] }>("/api/ai/config/test");
      setTestMsg(res.message);
      if (res.ok && res.models.length && !model) setModel(res.models[0]);
    } catch {
      setTestMsg(t("ai.testFailed"));
    } finally {
      setTesting(false);
    }
  }

  return (
    <div className="card p-5">
      <div className="mb-1 flex items-center gap-2">
        <Bot className="size-4 text-accent" />
        <p className="text-[0.875rem] font-semibold text-text">{t("ai.configTitle")}</p>
        <span
          className={`ms-auto rounded-full px-2 py-0.5 text-[0.6875rem] ${
            data?.configured ? "bg-success-soft text-success" : "bg-warning-soft text-warning"
          }`}
        >
          {data?.configured ? t("ai.configured") : t("ai.notConfigured")}
        </span>
      </div>
      <p className="mb-3 text-[0.75rem] text-text-secondary">{t("ai.configDesc")}</p>

      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text">
            <Server className="size-3.5 text-text-tertiary" /> {t("ai.baseUrl")}
          </label>
          <Input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://api.arena.ai/v1" />
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="flex items-center gap-1.5 text-[0.8125rem] font-medium text-text">
            <KeyRound className="size-3.5 text-text-tertiary" /> {t("ai.apiKey")}
          </label>
          <Input
            type="password"
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
            placeholder={data?.configured ? t("ai.keyHidden") : t("ai.apiKeyPlaceholder")}
            autoComplete="off"
          />
          <p className="text-[0.6875rem] text-text-tertiary">{t("ai.keyHint")}</p>
        </div>
        <div className="flex flex-col gap-1.5">
          <label className="text-[0.8125rem] font-medium text-text">{t("ai.model")}</label>
          <Input value={model} onChange={(e) => setModel(e.target.value)} placeholder="coding-router-preview" />
        </div>
      </div>

      <div className="mt-4 flex items-center gap-2">
        <Button loading={saving} onClick={() => void save()}>
          <Save /> {t("ai.save")}
        </Button>
        <Button variant="secondary" loading={testing} onClick={() => void test()}>
          <PlugZap /> {t("ai.test")}
        </Button>
        {testMsg && <span className="text-[0.75rem] text-text-secondary">{testMsg}</span>}
      </div>
    </div>
  );
}
