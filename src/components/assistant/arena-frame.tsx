"use client";

import * as React from "react";
import { ExternalLink, RefreshCw, Sparkles, Info } from "lucide-react";

const ARENA_AGENT_URL = "https://arena.ai/agent";

/**
 * Embeds the real Arena.ai Agent Mode page (where you talk to the Arena agent)
 * inside the Home Ritm platform. If arena.ai refuses to render in a frame,
 * the "open" button always works as a fallback.
 */
export function ArenaFrame() {
  const [frameKey, setFrameKey] = React.useState(0);
  const [loaded, setLoaded] = React.useState(false);

  return (
    <div className="flex h-[calc(100vh-16rem)] min-h-[480px] flex-col">
      {/* Toolbar */}
      <div className="card flex items-center gap-2 rounded-b-none border-b border-border px-3 py-2">
        <span className="flex size-7 items-center justify-center rounded-[8px] gradient-brand text-white">
          <Sparkles className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[0.8125rem] font-semibold text-text">Arena — Agent Mode</p>
          <p className="truncate text-[0.6875rem] text-text-tertiary">arena.ai/agent</p>
        </div>
        <div className="ms-auto flex items-center gap-1.5">
          <button
            onClick={() => {
              setLoaded(false);
              setFrameKey((k) => k + 1);
            }}
            className="rounded-[8px] border border-border px-2.5 py-1.5 text-[0.75rem] text-text-secondary transition-colors hover:border-accent hover:text-accent"
            aria-label="Обновить"
          >
            <RefreshCw className="size-3.5" />
          </button>
          <a
            href={ARENA_AGENT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-[8px] gradient-brand px-3 py-1.5 text-[0.75rem] font-medium text-white shadow-sm"
          >
            <ExternalLink className="size-3.5" /> Открыть Arena
          </a>
        </div>
      </div>

      {/* The real Arena page */}
      <div className="relative flex-1 overflow-hidden rounded-t-none border border-border bg-surface">
        {!loaded && (
          <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-2 bg-surface">
            <RefreshCw className="size-6 animate-spin text-accent" />
            <p className="text-[0.75rem] text-text-tertiary">Загрузка arena.ai/agent…</p>
          </div>
        )}
        <iframe
          key={frameKey}
          src={ARENA_AGENT_URL}
          title="Arena — Agent Mode"
          className="size-full border-0"
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals"
          referrerPolicy="no-referrer"
          onLoad={() => setLoaded(true)}
        />
      </div>

      {/* Honest hint */}
      <div className="mt-2 flex items-start gap-2 rounded-[10px] border border-border bg-surface-2 px-3 py-2">
        <Info className="mt-0.5 size-3.5 shrink-0 text-text-tertiary" />
        <p className="text-[0.6875rem] leading-relaxed text-text-secondary">
          Если окно остаётся пустым — arena.ai запрещает встраивание в другие страницы своей политикой безопасности.
          В этом случае нажмите «Открыть Arena»: интерфейс откроется в новой вкладке с вашим входом. Если внутри рамки
          вы не авторизованы — войдите в аккаунт прямо в рамке или через новую вкладку.
        </p>
      </div>
    </div>
  );
}
