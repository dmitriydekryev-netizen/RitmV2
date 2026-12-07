"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Eye, EyeOff, Lock, User, ShieldCheck, Activity, LayoutGrid, Globe } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { api, ApiRequestError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const [login, setLogin] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError(null);
    try {
      await api.post("/api/auth/login", { login, password });
      toast.success("Welcome back", "Signed in to Home Ritm.");
      router.replace("/overview");
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : "Sign in failed.";
      setError(message);
      toast.error("Sign in failed", message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-4 py-10">
      {/* Subtle backdrop */}
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full bg-accent/[0.055] blur-3xl" />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/30 to-transparent" />
      </div>

      <motion.div
        initial={{ opacity: 0, y: 14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative w-full max-w-[380px]"
      >
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <div className="flex size-12 items-center justify-center rounded-[13px] bg-accent text-white shadow-[var(--shadow-md)]">
            <Activity className="size-6" strokeWidth={2.2} />
          </div>
          <div>
            <h1 className="text-[1.375rem] font-semibold tracking-[-0.025em] text-text">
              Home Ritm
            </h1>
            <p className="mt-1 text-[0.8125rem] text-text-secondary">
              Internal work platform — sign in to continue
            </p>
          </div>
        </div>

        {/* Form card */}
        <div className="card p-7 shadow-[var(--shadow-lg)]">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login" className="text-[0.8125rem] font-medium text-text">
                Login
              </label>
              <Input
                id="login"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder="Enter your login"
                autoComplete="username"
                autoFocus
                icon={<User />}
                error={!!error}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="password" className="text-[0.8125rem] font-medium text-text">
                  Password
                </label>
              </div>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  autoComplete="current-password"
                  icon={<Lock />}
                  error={!!error}
                  required
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-text-tertiary transition-colors hover:bg-surface-2 hover:text-text"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <motion.p
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                className="rounded-[8px] bg-danger-soft px-3 py-2 text-[0.75rem] font-medium text-danger"
                role="alert"
              >
                {error}
              </motion.p>
            )}

            <Button type="submit" size="lg" className="w-full mt-1" loading={loading}>
              Sign in
            </Button>
          </form>
        </div>

        {/* Trust markers */}
        <div className="mt-6 flex items-center justify-center gap-4 text-[0.6875rem] text-text-tertiary">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" /> Encrypted sessions
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-3.5" /> Closed platform
          </span>
        </div>

        <div className="mt-4 flex items-center justify-center gap-5 text-text-tertiary">
          <LayoutGrid className="size-4" strokeWidth={1.6} />
          <Activity className="size-4" strokeWidth={1.6} />
          <Globe className="size-4" strokeWidth={1.6} />
        </div>
      </motion.div>
    </div>
  );
}
