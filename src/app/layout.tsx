import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import { ToastProvider } from "@/components/ui/toast";
import { ThemeProvider } from "@/components/theme-provider";
import { SwRegister } from "@/components/sw-register";
import { LanguageProvider, type Lang } from "@/lib/i18n";
import "@fontsource-variable/plus-jakarta-sans";
import "@fontsource-variable/jetbrains-mono";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Home Ritm", template: "%s · Home Ritm" },
  description:
    "Home Ritm — closed internal work platform for projects, kanban boards, site monitoring and knowledge base.",
  applicationName: "Home Ritm",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Home Ritm",
  },
  icons: {
    icon: "/icons/icon-512.png",
    apple: "/icons/icon-512.png",
  },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0c0c0e" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const cookieStore = await cookies();
  const cookieTheme = cookieStore.get("ritm_theme")?.value;
  const theme = cookieTheme === "light" ? "light" : "dark";
  const lang: Lang = cookieStore.get("ritm_lang")?.value === "en" ? "en" : "ru";

  return (
    <html lang={lang} className={theme === "dark" ? "dark" : "light"} suppressHydrationWarning>
      <body className="min-h-screen antialiased">
        <ThemeProvider initialTheme={theme}>
          <LanguageProvider initialLang={lang}>
            <SwRegister />
            <ToastProvider>{children}</ToastProvider>
          </LanguageProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
