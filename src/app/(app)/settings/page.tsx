"use client";

import * as React from "react";
import Link from "next/link";
import { Bell, Globe, Languages, Monitor, Moon, Palette, Save, Shield, Sun, User } from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/toast";
import { useTheme } from "@/components/theme-provider";
import { useLang } from "@/lib/i18n";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import type { MeDto } from "@/lib/types";

interface SettingsPayload {
  settings: {
    theme: string;
    notifyTaskAssigned: boolean;
    notifyTaskComments: boolean;
    notifyDeadlines: boolean;
    notifySiteDown: boolean;
    notifySiteUp: boolean;
    telegramNotifications: boolean;
  } | null;
  telegramConfigured: boolean;
}

function SectionCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: React.ElementType;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card p-6">
      <div className="mb-5 flex items-start gap-3.5">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft">
          <Icon className="size-4.5 text-accent" strokeWidth={1.9} />
        </span>
        <div>
          <p className="text-[0.9375rem] font-semibold text-text">{title}</p>
          <p className="mt-0.5 text-[0.8125rem] text-text-secondary">{description}</p>
        </div>
      </div>
      {children}
    </div>
  );
}

export default function SettingsPage() {
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const { t, lang, setLang } = useLang();
  const meApi = useApi<MeDto>("/api/auth/me");
  const settingsApi = useApi<SettingsPayload>("/api/settings");

  const [prefs, setPrefs] = React.useState({
    notifyTaskAssigned: true,
    notifyTaskComments: true,
    notifyDeadlines: true,
    notifySiteDown: true,
    notifySiteUp: true,
    telegramNotifications: false,
  });
  const [telegramChatId, setTelegramChatId] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [appSettings, setAppSettings] = React.useState({ defaultMonitorIntervalSec: 300, inviteExpiryDays: 7 });
  const [savingApp, setSavingApp] = React.useState(false);

  const isSuperAdmin = meApi.data?.user?.role === "super_admin";

  React.useEffect(() => {
    if (settingsApi.data?.settings) {
      setPrefs({
        notifyTaskAssigned: settingsApi.data.settings.notifyTaskAssigned,
        notifyTaskComments: settingsApi.data.settings.notifyTaskComments,
        notifyDeadlines: settingsApi.data.settings.notifyDeadlines,
        notifySiteDown: settingsApi.data.settings.notifySiteDown,
        notifySiteUp: settingsApi.data.settings.notifySiteUp,
        telegramNotifications: settingsApi.data.settings.telegramNotifications,
      });
    }
    if (meApi.data?.user) {
      setTelegramChatId((meApi.data.user as { telegramChatId?: string | null }).telegramChatId ?? "");
    }
  }, [settingsApi.data, meApi.data]);

  async function savePrefs() {
    setSaving(true);
    try {
      await api.patch("/api/settings", prefs);
      await api.patch("/api/profile", { telegramChatId });
      toast.success(t("settings.saved"));
    } catch (err) {
      toast.error("Could not save settings", err instanceof Error ? err.message : undefined);
    } finally {
      setSaving(false);
    }
  }

  async function saveAppSettings() {
    setSavingApp(true);
    try {
      await api.put("/api/settings", appSettings);
      toast.success("Application settings saved");
    } catch (err) {
      toast.error("Could not save application settings", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingApp(false);
    }
  }

  return (
    <>
      <PageHeader
        title={t("settings.title")}
        description={t("settings.subtitle")}
        actions={
          <Button loading={saving} onClick={() => void savePrefs()}>
            <Save /> {t("common.save")}
          </Button>
        }
      />

      <div className="flex flex-col gap-5">
        {/* Appearance */}
        <SectionCard
          icon={Palette}
          title={t("settings.appearance")}
          description={t("settings.themeDesc")}
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {(
              [
                { value: "dark", label: t("header.dark"), desc: t("settings.themeDarkDesc"), icon: Moon },
                { value: "light", label: t("header.light"), desc: t("settings.themeLightDesc"), icon: Sun },
              ] as const
            ).map((opt) => (
              <button
                key={opt.value}
                onClick={() => setTheme(opt.value)}
                className={cn(
                  "flex items-center gap-3 rounded-[11px] border p-4 text-left transition-all hover:-translate-y-[1px]",
                  theme === opt.value ? "border-accent bg-accent-soft" : "border-border hover:border-border-strong"
                )}
              >
                <span
                  className={cn(
                    "flex size-10 items-center justify-center rounded-[10px]",
                    theme === opt.value ? "gradient-brand text-white" : "bg-surface-2 text-text-secondary"
                  )}
                >
                  <opt.icon className="size-5" />
                </span>
                <div>
                  <p className="text-[0.875rem] font-semibold text-text">{opt.label}</p>
                  <p className="text-[0.75rem] text-text-secondary">{opt.desc}</p>
                </div>
                {theme === opt.value && <Badge variant="accent" className="ml-auto">{t("status.active")}</Badge>}
              </button>
            ))}
          </div>

          {/* Language */}
          <div className="mt-4">
            <p className="mb-2 text-[0.8125rem] font-medium text-text">{t("common.language")}</p>
            <div className="flex gap-2">
              {(["ru", "en"] as const).map((code) => (
                <button
                  key={code}
                  onClick={() => setLang(code)}
                  className={cn(
                    "flex items-center gap-2 rounded-[10px] border px-4 py-2.5 text-[0.8125rem] font-medium transition-all hover:-translate-y-[1px]",
                    lang === code
                      ? "border-accent bg-accent-soft text-accent-soft-text"
                      : "border-border text-text-secondary hover:border-border-strong"
                  )}
                >
                  <Languages className="size-4" />
                  {code === "ru" ? "Русский" : "English"}
                  {lang === code && <Badge variant="accent">{t("status.active")}</Badge>}
                </button>
              ))}
            </div>
            <p className="mt-1.5 text-[0.75rem] text-text-tertiary">{t("settings.languageDesc")}</p>
          </div>
        </SectionCard>

        {/* Notifications */}
        <SectionCard
          icon={Bell}
          title={t("settings.notifications")}
          description={t("settings.notificationsDesc")}
        >
          <div className="flex flex-col divide-y divide-border">
            {(
              [
                { key: "notifyTaskAssigned" as const, label: t("settings.notifAssigned"), desc: "When a task is assigned to you" },
                { key: "notifyTaskComments" as const, label: t("settings.notifComments"), desc: "New comments and moves on your tasks" },
                { key: "notifyDeadlines" as const, label: t("settings.notifDeadlines"), desc: "Due-soon and overdue task reminders" },
                { key: "notifySiteDown" as const, label: t("settings.notifSiteDown"), desc: "When a monitored site becomes unavailable" },
                { key: "notifySiteUp" as const, label: t("settings.notifSiteUp"), desc: "When a monitored site is back online" },
              ]
            ).map((row) => (
              <label key={row.key} className="flex cursor-pointer items-center justify-between gap-4 py-3.5">
                <div>
                  <p className="text-[0.8125rem] font-medium text-text">{row.label}</p>
                  <p className="text-[0.75rem] text-text-secondary">{row.desc}</p>
                </div>
                <Switch
                  checked={prefs[row.key]}
                  onCheckedChange={(v) => setPrefs((p) => ({ ...p, [row.key]: v }))}
                />
              </label>
            ))}
          </div>
        </SectionCard>

        {/* Telegram */}
        <SectionCard
          icon={Globe}
          title="Telegram notifications"
          description="Forward important alerts to Telegram through your bot."
        >
          <div className="flex flex-col gap-4">
            {!settingsApi.data?.telegramConfigured && (
              <div className="rounded-[10px] border border-warning/40 bg-warning-soft px-4 py-3 text-[0.8125rem] text-warning">
                The Telegram bot is not configured on the server. Set TELEGRAM_BOT_TOKEN in the environment to enable delivery.
              </div>
            )}
            <label className="flex cursor-pointer items-center justify-between gap-4">
              <div>
                <p className="text-[0.8125rem] font-medium text-text">Enable Telegram delivery</p>
                <p className="text-[0.75rem] text-text-secondary">Send notifications to your Telegram chat</p>
              </div>
              <Switch
                checked={prefs.telegramNotifications}
                onCheckedChange={(v) => setPrefs((p) => ({ ...p, telegramNotifications: v }))}
              />
            </label>
            <div className="flex flex-col gap-1.5">
              <label className="text-[0.8125rem] font-medium">Telegram chat ID</label>
              <Input
                value={telegramChatId}
                onChange={(e) => setTelegramChatId(e.target.value)}
                placeholder="e.g. 123456789"
                className="max-w-sm"
              />
              <p className="text-[0.6875rem] text-text-tertiary">
                Message your bot once, then find the chat id via getUpdates.
              </p>
            </div>
          </div>
        </SectionCard>

        {/* Admin app settings */}
        {isSuperAdmin && (
          <SectionCard
            icon={Shield}
            title="Platform defaults"
            description="Global defaults for all users. Super Admin only."
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Default monitoring interval (seconds)</label>
                <Input
                  type="number"
                  min={60}
                  max={86400}
                  value={appSettings.defaultMonitorIntervalSec}
                  onChange={(e) => setAppSettings((s) => ({ ...s, defaultMonitorIntervalSec: Number(e.target.value) }))}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Invite link validity (days)</label>
                <Input
                  type="number"
                  min={1}
                  max={90}
                  value={appSettings.inviteExpiryDays}
                  onChange={(e) => setAppSettings((s) => ({ ...s, inviteExpiryDays: Number(e.target.value) }))}
                />
              </div>
            </div>
            <div className="mt-4">
              <Button variant="secondary" loading={savingApp} onClick={() => void saveAppSettings()}>
                <Save /> Save platform defaults
              </Button>
            </div>
          </SectionCard>
        )}

        {/* Account shortcut */}
        <SectionCard
          icon={User}
          title="Account"
          description="Profile details, password and active sessions."
        >
          <Button asChild variant="secondary">
            <Link href="/profile">Go to profile settings</Link>
          </Button>
        </SectionCard>
      </div>
    </>
  );
}
