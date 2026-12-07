"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import {
  Eye,
  EyeOff,
  Lock,
  User,
  ShieldCheck,
  Activity,
  Languages,
  Moon,
  Sun,
  ArrowRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { useTheme } from "@/components/theme-provider";
import { useLang } from "@/lib/i18n";
import { BiometricLogin } from "@/components/auth/biometric-login";
import { api, ApiRequestError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const toast = useToast();
  const { theme, toggle } = useTheme();
  const { t, lang, setLang } = useLang();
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
      toast.success(t("login.title"), "Home Ritm");
      router.replace("/overview");
      router.refresh();
    } catch (err) {
      const message = err instanceof ApiRequestError ? err.message : t("login.error");
      setError(message);
      toast.error(t("login.error"), message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-bg px-4 py-10">
      {/* Animated backdrop orbs */}
      <div className="pointer-events-none absolute inset-0" aria-hidden>
        <div className="orb size-[560px] -top-64 left-1/2 -translate-x-1/2 bg-accent/[0.10]" />
        <div className="orb size-[380px] -bottom-40 -left-32 bg-info/[0.08]" style={{ animationDelay: "-4s" }} />
        <div className="orb size-[320px] top-1/3 -right-24 bg-accent/[0.07]" style={{ animationDelay: "-8s" }} />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-accent/40 to-transparent" />
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, var(--border-strong) 1px, transparent 0)",
            backgroundSize: "28px 28px",
            maskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)",
            WebkitMaskImage: "radial-gradient(ellipse 70% 60% at 50% 40%, black, transparent)",
          }}
        />
      </div>

      {/* Top-right controls */}
      <div className="absolute right-4 top-4 z-10 flex items-center gap-1">
        <button
          onClick={() => setLang(lang === "ru" ? "en" : "ru")}
          className="flex items-center gap-1.5 rounded-[9px] border border-border bg-surface/70 px-2.5 py-1.5 text-text-secondary backdrop-blur-md transition-colors hover:text-text"
          aria-label={t("header.changeLanguage")}
        >
          <Languages className="size-3.5" />
          <span className="text-[0.625rem] font-bold tracking-wider">{lang.toUpperCase()}</span>
        </button>
        <button
          onClick={toggle}
          className="rounded-[9px] border border-border bg-surface/70 p-1.5 text-text-secondary backdrop-blur-md transition-colors hover:text-text"
          aria-label={t("header.toggleTheme")}
        >
          {theme === "dark" ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
        </button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: [0.2, 0.8, 0.2, 1] }}
        className="relative w-full max-w-[400px]"
      >
        {/* Brand */}
        <div className="mb-8 flex flex-col items-center gap-3 text-center">
          <motion.div
            initial={{ scale: 0.7, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ delay: 0.08, type: "spring", stiffness: 180, damping: 16 }}
            className="gradient-brand glow-accent flex size-14 items-center justify-center rounded-[15px] text-white"
          >
            <Activity className="size-7" strokeWidth={2.2} />
          </motion.div>
          <div>
            <h1 className="text-[1.5rem] font-semibold tracking-[-0.03em] text-text">
              Home <span className="text-gradient">Ritm</span>
            </h1>
            <p className="mt-1 text-[0.8125rem] text-text-secondary">{t("login.subtitle")}</p>
          </div>
        </div>

        {/* Form card */}
        <div className="card glass p-7 shadow-[var(--shadow-lg)]">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="login" className="text-[0.8125rem] font-medium text-text">
                {t("login.login")}
              </label>
              <Input
                id="login"
                value={login}
                onChange={(e) => setLogin(e.target.value)}
                placeholder={t("login.login")}
                autoComplete="username"
                autoFocus
                icon={<User />}
                error={!!error}
                required
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <label htmlFor="password" className="text-[0.8125rem] font-medium text-text">
                {t("login.password")}
              </label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={t("login.password")}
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
                  aria-label={t("login.password")}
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
              {loading ? t("login.signingIn") : t("login.signIn")}
              {!loading && <ArrowRight className="size-4" />}
            </Button>
            <BiometricLogin />
          </form>
        </div>

        {/* Trust markers */}
        <div className="mt-6 flex items-center justify-center gap-4 text-[0.6875rem] text-text-tertiary">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="size-3.5" /> {t("login.encrypted")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="size-3.5" /> {t("login.closed")}
          </span>
        </div>
        <p className="mt-3 text-center text-[0.6875rem] tracking-wide text-text-tertiary">
          {t("login.brandLine")}
        </p>
      </motion.div>
    </div>
  );
}
