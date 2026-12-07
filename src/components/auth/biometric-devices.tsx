"use client";

import * as React from "react";
import { Fingerprint, Smartphone, Trash2, ShieldCheck } from "lucide-react";
import { startRegistration } from "@simplewebauthn/browser";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { useLang } from "@/lib/i18n";
import { api } from "@/lib/api";
import { formatRelative } from "@/lib/utils";

interface Device {
  id: string;
  deviceName: string;
  createdAt: string;
  lastUsedAt: string | null;
}

/** Face ID / Touch ID device management (register + list + remove). */
export function BiometricDevices() {
  const { t } = useLang();
  const toast = useToast();
  const { data, refetch } = useApi<{ rows: Device[] }>("/api/auth/webauthn/credentials");
  const [adding, setAdding] = React.useState(false);

  const rows = data?.rows ?? [];

  async function addDevice() {
    setAdding(true);
    try {
      const { options } = await api.post<{ options: unknown }>("/api/auth/webauthn/register/options", {});
      const response = await startRegistration({ optionsJSON: options as never });
      await api.post("/api/auth/webauthn/register/verify", {
        response,
        deviceName: t("bio.defaultName"),
      });
      toast.success(t("bio.added"));
      void refetch();
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) toast.error(t("bio.failed"));
    } finally {
      setAdding(false);
    }
  }

  async function remove(id: string) {
    try {
      await api.delete(`/api/auth/webauthn/credentials/${id}`);
      toast.success(t("bio.deleted"));
      void refetch();
    } catch {
      toast.error(t("common.error"));
    }
  }

  return (
    <div className="card p-5">
      <div className="mb-1 flex items-center gap-2">
        <ShieldCheck className="size-4 text-accent" />
        <p className="text-[0.875rem] font-semibold text-text">{t("bio.title")}</p>
      </div>
      <p className="mb-3 text-[0.75rem] text-text-secondary">{t("bio.desc")}</p>

      {rows.length === 0 ? (
        <p className="rounded-[10px] bg-surface-2 px-3 py-2.5 text-[0.75rem] text-text-tertiary">{t("bio.noDevices")}</p>
      ) : (
        <div className="mb-3 flex flex-col gap-2">
          {rows.map((d) => (
            <div key={d.id} className="flex items-center gap-3 rounded-[10px] border border-border px-3 py-2.5">
              <span className="flex size-9 items-center justify-center rounded-full bg-accent-soft text-accent">
                <Smartphone className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.8125rem] font-medium text-text">{d.deviceName}</p>
                <p className="text-[0.6875rem] text-text-tertiary">
                  {t("bio.lastUsed")}: {d.lastUsedAt ? formatRelative(d.lastUsedAt) : "—"}
                </p>
              </div>
              <button
                onClick={() => void remove(d.id)}
                className="rounded-md p-1.5 text-text-tertiary hover:bg-danger-soft hover:text-danger"
                aria-label={t("common.delete")}
              >
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      <Button variant="secondary" loading={adding} onClick={() => void addDevice()}>
        <Fingerprint className="size-4" /> {t("bio.add")}
      </Button>
    </div>
  );
}
