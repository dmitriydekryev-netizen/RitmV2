"use client";

import * as React from "react";
import {
  Camera,
  KeyRound,
  Laptop,
  LogOut,
  Save,
  ShieldCheck,
  Smartphone,
  User,
} from "lucide-react";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/confirm";
import { SkeletonCard } from "@/components/ui/skeleton";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { api } from "@/lib/api";
import { formatDateTime, formatRelative, ROLE_LABELS } from "@/lib/utils";
import type { MeDto, SessionDto, UserDto } from "@/lib/types";

export default function ProfilePage() {
  const toast = useToast();
  const meApi = useApi<MeDto>("/api/auth/me");
  const sessionsApi = useApi<{ sessions: Array<SessionDto & { current: boolean }> }>("/api/auth/sessions");
  const activityApi = useApi<{ rows: Array<{ id: string; action: string; createdAt: string; ip: string | null }> }>(
    "/api/activity?limit=8"
  );

  const user = meApi.data?.user;

  const [profile, setProfile] = React.useState({ firstName: "", lastName: "", email: "", telegramChatId: "" });
  const [savingProfile, setSavingProfile] = React.useState(false);
  const [pw, setPw] = React.useState({ current: "", next: "", confirm: "" });
  const [savingPw, setSavingPw] = React.useState(false);
  const [revokeAllOpen, setRevokeAllOpen] = React.useState(false);
  const [revoking, setRevoking] = React.useState<SessionDto | null>(null);
  const avatarInputRef = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => {
    if (user) {
      setProfile({
        firstName: user.firstName ?? "",
        lastName: user.lastName ?? "",
        email: user.email ?? "",
        telegramChatId: (user as { telegramChatId?: string | null }).telegramChatId ?? "",
      });
    }
  }, [user]);

  async function saveProfile() {
    setSavingProfile(true);
    try {
      await api.patch("/api/profile", {
        firstName: profile.firstName.trim(),
        lastName: profile.lastName.trim(),
        email: profile.email.trim(),
        telegramChatId: profile.telegramChatId.trim(),
      });
      toast.success("Profile updated");
      void meApi.refetch();
    } catch (err) {
      toast.error("Could not update the profile", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingProfile(false);
    }
  }

  async function changePassword() {
    if (pw.next !== pw.confirm) {
      toast.warning("Passwords do not match", "Repeat the new password correctly.");
      return;
    }
    setSavingPw(true);
    try {
      await api.post("/api/auth/password", {
        currentPassword: pw.current,
        newPassword: pw.next,
      });
      toast.success("Password changed");
      setPw({ current: "", next: "", confirm: "" });
    } catch (err) {
      toast.error("Could not change the password", err instanceof Error ? err.message : undefined);
    } finally {
      setSavingPw(false);
    }
  }

  async function uploadAvatar(file: File) {
    const form = new FormData();
    form.append("avatar", file);
    try {
      const res = await fetch("/api/profile", {
        method: "POST",
        headers: { "x-ritm-client": "1" },
        body: form,
      });
      const payload = await res.json();
      if (!payload.ok) throw new Error(payload.error ?? "Upload failed");
      toast.success("Avatar updated");
      void meApi.refetch();
    } catch (err) {
      toast.error("Could not upload the avatar", err instanceof Error ? err.message : undefined);
    }
  }

  async function revokeSession(sessionId: string) {
    try {
      await api.delete(`/api/auth/sessions/${sessionId}`);
      toast.success("Session revoked");
      setRevoking(null);
      void sessionsApi.refetch();
    } catch (err) {
      toast.error("Could not revoke the session", err instanceof Error ? err.message : undefined);
    }
  }

  async function revokeAll() {
    try {
      await api.delete("/api/auth/sessions");
      toast.success("Other sessions revoked");
      setRevokeAllOpen(false);
      void sessionsApi.refetch();
    } catch (err) {
      toast.error("Could not revoke sessions", err instanceof Error ? err.message : undefined);
    }
  }

  if (meApi.loading && !user) {
    return (
      <>
        <PageHeader title="Profile" />
        <SkeletonCard />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Profile"
        description="Manage your personal data, security and sessions."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_380px]">
        {/* Left column */}
        <div className="flex flex-col gap-5">
          {/* Personal data */}
          <div className="card p-6">
            <div className="mb-5 flex items-center gap-4">
              <div className="relative">
                <Avatar name={`${profile.firstName} ${profile.lastName}`.trim() || user?.login} src={user?.avatarPath} className="size-16 text-lg" />
                <button
                  onClick={() => avatarInputRef.current?.click()}
                  className="absolute -bottom-1 -right-1 flex size-7 items-center justify-center rounded-full border border-border bg-surface text-text-secondary shadow-sm transition-colors hover:text-accent"
                  title="Change avatar"
                >
                  <Camera className="size-3.5" />
                </button>
                <input
                  ref={avatarInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void uploadAvatar(f);
                    e.target.value = "";
                  }}
                />
              </div>
              <div>
                <p className="text-lg font-semibold tracking-[-0.015em] text-text">
                  {`${profile.firstName} ${profile.lastName}`.trim() || user?.login}
                </p>
                <div className="mt-1 flex items-center gap-2">
                  <Badge variant="accent">{user ? ROLE_LABELS[user.role] : ""}</Badge>
                  <span className="text-[0.75rem] text-text-tertiary">@{user?.login}</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">First name</label>
                <Input value={profile.firstName} onChange={(e) => setProfile((p) => ({ ...p, firstName: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Last name</label>
                <Input value={profile.lastName} onChange={(e) => setProfile((p) => ({ ...p, lastName: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Email</label>
                <Input type="email" value={profile.email} onChange={(e) => setProfile((p) => ({ ...p, email: e.target.value }))} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Telegram chat ID</label>
                <Input value={profile.telegramChatId} onChange={(e) => setProfile((p) => ({ ...p, telegramChatId: e.target.value }))} placeholder="Optional" />
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
              <div>
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Registered</p>
                <p className="mt-0.5 text-[0.8125rem] text-text">{user ? formatDateTime(user.createdAt) : "—"}</p>
              </div>
              <Button loading={savingProfile} onClick={() => void saveProfile()}>
                <Save /> Save profile
              </Button>
            </div>
          </div>

          {/* Password */}
          <div className="card p-6">
            <div className="mb-5 flex items-start gap-3.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft">
                <KeyRound className="size-4.5 text-accent" strokeWidth={1.9} />
              </span>
              <div>
                <p className="text-[0.9375rem] font-semibold text-text">Change password</p>
                <p className="mt-0.5 text-[0.8125rem] text-text-secondary">
                  Use at least 10 characters with letters and digits.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Current password</label>
                <Input type="password" value={pw.current} onChange={(e) => setPw((p) => ({ ...p, current: e.target.value }))} autoComplete="current-password" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">New password</label>
                <Input type="password" value={pw.next} onChange={(e) => setPw((p) => ({ ...p, next: e.target.value }))} autoComplete="new-password" />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Repeat new password</label>
                <Input type="password" value={pw.confirm} onChange={(e) => setPw((p) => ({ ...p, confirm: e.target.value }))} autoComplete="new-password" />
              </div>
            </div>
            <div className="mt-4 flex justify-end">
              <Button loading={savingPw} disabled={!pw.current || !pw.next || !pw.confirm} onClick={() => void changePassword()}>
                <ShieldCheck /> Change password
              </Button>
            </div>
          </div>

          {/* Activity */}
          <div className="card p-6">
            <p className="mb-4 text-[0.9375rem] font-semibold text-text">Recent activity</p>
            <div className="flex flex-col gap-2.5">
              {(activityApi.data?.rows ?? []).map((a) => (
                <div key={a.id} className="flex items-start gap-2.5">
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-accent" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8125rem] text-text">{a.action.replace(/\./g, " · ")}</p>
                    <p className="text-[0.6875rem] text-text-tertiary">{formatDateTime(a.createdAt)} · {formatRelative(a.createdAt)}</p>
                  </div>
                </div>
              ))}
              {(activityApi.data?.rows ?? []).length === 0 && (
                <p className="py-4 text-center text-[0.8125rem] text-text-tertiary">No activity yet.</p>
              )}
            </div>
          </div>
        </div>

        {/* Right column: sessions */}
        <div className="card h-fit p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-[0.9375rem] font-semibold text-text">Active sessions</p>
              <p className="mt-0.5 text-[0.75rem] text-text-secondary">Devices signed in to your account.</p>
            </div>
            <Button variant="ghost" size="sm" className="text-danger hover:bg-danger-soft" onClick={() => setRevokeAllOpen(true)}>
              <LogOut /> Revoke others
            </Button>
          </div>

          <div className="flex flex-col gap-2.5">
            {(sessionsApi.data?.sessions ?? []).map((s) => {
              const isMobile = /mobile|android|iphone/i.test(s.userAgent ?? "");
              const Icon = isMobile ? Smartphone : Laptop;
              return (
                <div key={s.id} className="rounded-[10px] border border-border p-3.5">
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-[8px] bg-surface-2">
                      <Icon className="size-4 text-text-secondary" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-[0.8125rem] font-medium text-text">
                          {isMobile ? "Mobile device" : "Desktop browser"}
                        </p>
                        {s.current && <Badge variant="success">Current</Badge>}
                      </div>
                      <p className="mt-0.5 truncate text-[0.6875rem] text-text-tertiary">
                        {(s.userAgent ?? "").slice(0, 56)}…
                      </p>
                      <p className="mt-1 text-[0.6875rem] text-text-secondary">
                        {s.ip ? `${s.ip} · ` : ""}active {formatRelative(s.lastSeenAt)}
                      </p>
                    </div>
                    {!s.current && (
                      <button
                        onClick={() => setRevoking(s)}
                        className="rounded-md p-1 text-text-tertiary hover:bg-danger-soft hover:text-danger"
                        title="Revoke session"
                      >
                        <LogOut className="size-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {(sessionsApi.data?.sessions ?? []).length === 0 && (
              <p className="py-4 text-center text-[0.8125rem] text-text-tertiary">No active sessions.</p>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={revokeAllOpen}
        onOpenChange={setRevokeAllOpen}
        title="Revoke all other sessions?"
        description="All devices except this one will be signed out immediately."
        confirmLabel="Revoke sessions"
        destructive
        onConfirm={revokeAll}
      />

      <ConfirmDialog
        open={!!revoking}
        onOpenChange={(v) => !v && setRevoking(null)}
        title="Revoke this session?"
        description="The device will be signed out immediately."
        confirmLabel="Revoke session"
        destructive
        onConfirm={async () => {
          if (revoking) await revokeSession(revoking.id);
        }}
      />
    </>
  );
}
