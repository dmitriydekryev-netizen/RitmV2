"use client";

import * as React from "react";
import { Sidebar, SidebarRail, MobileMenu } from "./sidebar";
import { Header } from "./header";
import type { MeDto } from "@/lib/types";

export function AppShell({ me, children }: { me: MeDto; children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = React.useState(false);
  return (
    <div className="min-h-screen bg-bg">
      <Sidebar me={me} />
      <SidebarRail me={me} />
      <MobileMenu open={mobileOpen} onClose={() => setMobileOpen(false)} me={me} />
      <div className="flex min-h-screen flex-col md:pl-[72px] lg:pl-[248px]">
        <Header me={me} onOpenMobileMenu={() => setMobileOpen(true)} />
        <main className="flex-1 px-4 pb-16 pt-6 md:px-8 md:pt-8">
          <div className="mx-auto w-full max-w-[1440px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: React.ReactNode;
  description?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[1.5rem] font-semibold tracking-[-0.025em] text-text md:text-[1.625rem]">{title}</h1>
        {description && <p className="mt-1 text-[0.8125rem] text-text-secondary">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
