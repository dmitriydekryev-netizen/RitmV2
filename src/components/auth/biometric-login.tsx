"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Fingerprint } from "lucide-react";
import { startAuthentication } from "@simplewebauthn/browser";
import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import { useLang } from "@/lib/i18n";
import { api } from "@/lib/api";

/** Face ID / Touch ID sign-in (WebAuthn platform authenticator). */
export function BiometricLogin() {
  const router = useRouter();
  const toast = useToast();
  const { t } = useLang();
  const [loading, setLoading] = React.useState(false);
  const [supported, setSupported] = React.useState(false);

  React.useEffect(() => {
    setSupported(
      typeof window !== "undefined" &&
        !!window.PublicKeyCredential &&
        !!navigator.credentials?.get
    );
  }, []);

  if (!supported) return null;

  async function signIn() {
    setLoading(true);
    try {
      const { options } = await api.post<{ options: unknown }>("/api/auth/webauthn/auth/options", {});
      const response = await startAuthentication({ optionsJSON: options as never });
      await api.post("/api/auth/webauthn/auth/verify", { response });
      toast.success(t("bio.success"));
      router.replace("/overview");
      router.refresh();
    } catch (err) {
      const message =
        err instanceof Error && err.name === "NotAllowedError"
          ? t("bio.notConfigured")
          : t("bio.failed");
      toast.error(message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <div className="my-1 flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="text-[0.6875rem] text-text-tertiary">{t("bio.or")}</span>
        <div className="h-px flex-1 bg-border" />
      </div>
      <Button type="button" variant="secondary" size="lg" className="w-full" loading={loading} onClick={() => void signIn()}>
        <Fingerprint className="size-5" /> {t("bio.signIn")}
      </Button>
    </>
  );
}
