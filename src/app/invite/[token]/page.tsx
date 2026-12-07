"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Activity, AlertTriangle, Check, Lock, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { api, ApiRequestError } from "@/lib/api";
import { ROLE_LABELS } from "@/lib/utils";

interface InviteInfo {
  invite: {
    login: string;
    email: string | null;
    role: string;
    expiresAt: string;
  };
}

export default function AcceptInvitePage() {
  const params = useParams<{ token: string }>();
  const router = useRouter();
  const toast = useToast();

  const [invite, setInvite] = React.useState<InviteInfo["invite"] | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!params?.token) return;
    void (async () => {
      try {
        const res = await api.get<InviteInfo>(`/api/invite/${params.token}`);
        setInvite(res.invite);
      } catch (err) {
        setError(err instanceof ApiRequestError ? err.message : "This invitation is invalid.");
      } finally {
        setLoading(false);
      }
    })();
  }, [params?.token]);

  async function accept(e: React.FormEvent) {
    e.preventDefault();
    if (password !== confirm) {
      toast.warning("Passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      await api.post("/api/invite/accept", {
        token: params.token,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        password,
      });
      toast.success("Welcome to Home Ritm!", "Your account has been created.");
      router.replace("/overview");
      router.refresh();
    } catch (err) {
      toast.error("Could not accept the invitation", err instanceof ApiRequestError ? err.message : undefined);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-4 py-10">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-accent/[0.055] blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative w-full max-w-[400px]"
      >
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-[13px] bg-accent text-white shadow-[var(--shadow-md)]">
            <Activity className="size-6" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-[1.375rem] font-semibold tracking-[-0.025em] text-text">Join Home Ritm</h1>
            <p className="mt-1 text-[0.8125rem] text-text-secondary">
              {loading ? "Checking your invitation…" : invite ? `You were invited as ${ROLE_LABELS[invite.role] ?? invite.role}` : "Invitation"}
            </p>
          </div>
        </div>

        <div className="card p-7 shadow-[var(--shadow-lg)]">
          {loading ? (
            <p className="py-8 text-center text-[0.8125rem] text-text-tertiary">Validating the invitation…</p>
          ) : error || !invite ? (
            <div className="flex flex-col items-center gap-3 py-6 text-center">
              <span className="flex size-11 items-center justify-center rounded-full bg-danger-soft">
                <AlertTriangle className="size-5 text-danger" />
              </span>
              <p className="text-[0.9375rem] font-semibold text-text">Invitation unavailable</p>
              <p className="text-[0.8125rem] text-text-secondary">{error ?? "This invitation is invalid, expired or already used."}</p>
            </div>
          ) : (
            <form onSubmit={accept} className="flex flex-col gap-4">
              <div className="rounded-[9px] bg-surface-2 px-3.5 py-2.5">
                <p className="text-[0.6875rem] font-medium uppercase tracking-wider text-text-tertiary">Your login</p>
                <p className="mt-0.5 text-[0.9375rem] font-semibold text-text">@{invite.login}</p>
                {invite.email && <p className="text-[0.75rem] text-text-secondary">{invite.email}</p>}
              </div>

              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">First name</label>
                <Input value={firstName} onChange={(e) => setFirstName(e.target.value)} icon={<User />} required autoFocus />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Last name</label>
                <Input value={lastName} onChange={(e) => setLastName(e.target.value)} />
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Password</label>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} icon={<Lock />} required minLength={10} />
                <p className="text-[0.6875rem] text-text-tertiary">At least 10 characters with letters and digits.</p>
              </div>
              <div className="flex flex-col gap-1.5">
                <label className="text-[0.8125rem] font-medium">Repeat password</label>
                <Input type="password" value={confirm} onChange={(e) => setConfirm(e.target.value)} icon={<Lock />} required />
              </div>

              <Button type="submit" size="lg" className="w-full mt-1" loading={submitting}>
                <Check /> Create account
              </Button>
            </form>
          )}
        </div>
      </motion.div>
    </div>
  );
}
