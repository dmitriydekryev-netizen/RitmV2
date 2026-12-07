"use client";

import * as React from "react";
import {
  Bot,
  MessageCircle,
  Send,
  Square,
  Sparkles,
  Plus,
  Trash2,
  MessagesSquare,
  Wrench,
  Settings2,
} from "lucide-react";
import Link from "next/link";
import { PageHeader } from "@/components/layout/app-shell";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogBody } from "@/components/ui/dialog";
import { useToast } from "@/components/ui/toast";
import { useApi } from "@/hooks/use-api";
import { useLang, tr } from "@/lib/i18n";
import { api } from "@/lib/api";
import { cn } from "@/lib/utils";
import { MessageBubble, type ChatMessage } from "@/components/assistant/message-bubble";
import { ArenaFrame } from "@/components/assistant/arena-frame";

interface ChatRow {
  id: string;
  title: string;
  mode: string;
  model: string | null;
  updatedAt: string;
}

interface StreamEvent {
  t: "delta" | "tool" | "done" | "error";
  x?: string;
  name?: string;
  summary?: string;
  message?: string;
  model?: string;
}

const QUICK_PROMPTS = [
  "Что нового по проектам?",
  "Сводка по задачам команды",
  "Создай задачу «Проверить релиз» на доске",
  "Найди в базе знаний регламент релиза",
];

export default function AssistantPage() {
  const { t } = useLang();
  const toast = useToast();
  const chatsApi = useApi<{ rows: ChatRow[] }>("/api/ai/chats");
  const modelsApi = useApi<{ configured: boolean; current: string; models: string[] }>("/api/ai/models");

  const [activeId, setActiveId] = React.useState<string | null>(null);
  const [messages, setMessages] = React.useState<ChatMessage[]>([]);
  const [mode, setMode] = React.useState<"chat" | "agent">("chat");
  const [model, setModel] = React.useState<string>("");
  const [input, setInput] = React.useState("");
  const [streaming, setStreaming] = React.useState(false);
  const [streamText, setStreamText] = React.useState("");
  const [streamTools, setStreamTools] = React.useState<{ name: string }[]>([]);
  const [listOpen, setListOpen] = React.useState(false);
  const abortRef = React.useRef<AbortController | null>(null);
  const bottomRef = React.useRef<HTMLDivElement>(null);

  const chats = chatsApi.data?.rows ?? [];
  const configured = modelsApi.data?.configured ?? true;

  const [view, setView] = React.useState<"embed" | "chat">("embed");
  React.useEffect(() => {
    const saved = window.localStorage.getItem("ritm_arena_view");
    if (saved === "chat" || saved === "embed") setView(saved);
  }, []);
  const switchView = (v: "embed" | "chat") => {
    setView(v);
    window.localStorage.setItem("ritm_arena_view", v);
  };

  React.useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, streamText]);

  const loadChat = React.useCallback(
    async (id: string) => {
      setActiveId(id);
      setListOpen(false);
      try {
        const data = await api.get<{ chat: { mode: string; model: string | null }; messages: ChatMessage[] }>(
          `/api/ai/chats/${id}`
        );
        setMessages(data.messages);
        setMode(data.chat.mode === "agent" ? "agent" : "chat");
        setModel(data.chat.model ?? "");
      } catch {
        toast.error(t("common.error"));
      }
    },
    [t, toast]
  );

  async function newChat() {
    try {
      const data = await api.post<{ chat: ChatRow }>("/api/ai/chats", { mode });
      void chatsApi.refetch();
      setMessages([]);
      setActiveId(data.chat.id);
      setListOpen(false);
    } catch {
      toast.error(t("common.error"));
    }
  }

  async function removeChat(id: string) {
    try {
      await api.delete(`/api/ai/chats/${id}`);
      if (activeId === id) {
        setActiveId(null);
        setMessages([]);
      }
      void chatsApi.refetch();
    } catch {
      toast.error(t("common.error"));
    }
  }

  async function changeMode(next: "chat" | "agent") {
    setMode(next);
    if (activeId) {
      try {
        await api.patch(`/api/ai/chats/${activeId}`, { mode: next });
        void chatsApi.refetch();
      } catch {
        /* keep local */
      }
    }
  }

  async function changeModel(next: string) {
    setModel(next);
    if (activeId) {
      try {
        await api.patch(`/api/ai/chats/${activeId}`, { model: next });
      } catch {
        /* keep local */
      }
    }
  }

  async function send() {
    const text = input.trim();
    if (!text || streaming) return;
    setInput("");
    setStreamText("");
    setStreamTools([]);
    setStreaming(true);

    let chatId = activeId;
    if (!chatId) {
      try {
        const data = await api.post<{ chat: ChatRow }>("/api/ai/chats", { mode, model: model || undefined });
        chatId = data.chat.id;
        setActiveId(chatId);
        void chatsApi.refetch();
      } catch {
        setStreaming(false);
        toast.error(t("common.error"));
        return;
      }
    }

    setMessages((prev) => [
      ...prev,
      { id: `local-${Date.now()}`, role: "user", content: text, toolName: null },
    ]);

    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const res = await fetch(`/api/ai/chats/${chatId}/messages`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-ritm-client": "1" },
        body: JSON.stringify({ content: text, model: model || undefined }),
        signal: controller.signal,
        credentials: "same-origin",
      });
      if (!res.ok || !res.body) throw new Error("stream failed");
      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let full = "";
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";
        for (const line of lines) {
          if (!line.trim()) continue;
          let ev: StreamEvent;
          try {
            ev = JSON.parse(line);
          } catch {
            continue;
          }
          if (ev.t === "delta" && ev.x) {
            full += ev.x;
            setStreamText(full);
          } else if (ev.t === "tool" && ev.name) {
            setStreamTools((prev) => [...prev, { name: ev.name! }]);
          } else if (ev.t === "error") {
            toast.error(ev.message || t("ai.error"));
          }
        }
      }
      if (full) {
        setMessages((prev) => [
          ...prev,
          ...streamToolsToMessages(streamTools),
          { id: `ai-${Date.now()}`, role: "assistant", content: full, toolName: streamTools.map((s) => s.name).join(",") || null },
        ]);
      }
      if (chatId) void loadChatSilent(chatId);
    } catch (err) {
      if (!(err instanceof Error && err.name === "AbortError")) toast.error(t("ai.error"));
    } finally {
      setStreaming(false);
      setStreamText("");
      setStreamTools([]);
      abortRef.current = null;
    }
  }

  function streamToolsToMessages(tools: { name: string }[]): ChatMessage[] {
    return tools.map((tool, i) => ({
      id: `tool-${Date.now()}-${i}`,
      role: "tool" as const,
      content: "",
      toolName: tool.name,
    }));
  }

  async function loadChatSilent(id: string) {
    try {
      const data = await api.get<{ messages: ChatMessage[] }>(`/api/ai/chats/${id}`);
      setMessages(data.messages);
      void chatsApi.refetch();
    } catch {
      /* silent */
    }
  }

  const chatList = (
    <div className="flex h-full flex-col">
      <Button size="sm" className="w-full" onClick={() => void newChat()}>
        <Plus /> {t("ai.newChat")}
      </Button>
      <div className="mt-3 flex-1 space-y-1 overflow-y-auto">
        {chats.map((chat) => (
          <div
            key={chat.id}
            className={cn(
              "group flex cursor-pointer items-center gap-2 rounded-[10px] px-2.5 py-2 text-[0.8125rem] transition-colors",
              activeId === chat.id ? "bg-accent-soft text-accent" : "text-text-secondary hover:bg-surface-2"
            )}
            onClick={() => void loadChat(chat.id)}
          >
            {chat.mode === "agent" ? <Bot className="size-3.5 shrink-0" /> : <MessageCircle className="size-3.5 shrink-0" />}
            <span className="min-w-0 flex-1 truncate">{chat.title}</span>
            <button
              onClick={(e) => {
                e.stopPropagation();
                void removeChat(chat.id);
              }}
              className="hidden rounded p-1 text-text-tertiary hover:text-danger group-hover:block"
              aria-label={t("ai.deleteChat")}
            >
              <Trash2 className="size-3.5" />
            </button>
          </div>
        ))}
        {chats.length === 0 && (
          <p className="px-2 py-4 text-[0.75rem] text-text-tertiary">{t("ai.emptyChats")}</p>
        )}
      </div>
    </div>
  );

  return (
    <>
      <PageHeader
        title={t("ai.title")}
        description={t("ai.subtitle")}
        actions={
          <div className="flex rounded-[10px] bg-surface-2 p-0.5">
            <button
              onClick={() => switchView("embed")}
              className={cn(
                "rounded-[8px] px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                view === "embed" ? "gradient-brand text-white shadow-sm" : "text-text-secondary"
              )}
            >
              {t("ai.viewEmbed")}
            </button>
            <button
              onClick={() => switchView("chat")}
              className={cn(
                "rounded-[8px] px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                view === "chat" ? "bg-surface text-text shadow-sm" : "text-text-secondary"
              )}
            >
              {t("ai.viewChat")}
            </button>
          </div>
        }
      />

      {view === "embed" ? (
        <ArenaFrame />
      ) : (
      <div className="grid gap-4 lg:grid-cols-[260px_1fr]">
        {/* Chat list: desktop rail / mobile dialog */}
        <aside className="card hidden h-[calc(100vh-16rem)] min-h-[420px] p-3 lg:block">{chatList}</aside>
        <Dialog open={listOpen} onOpenChange={setListOpen}>
          <DialogContent title={t("ai.chats")}>
            <DialogBody>{chatList}</DialogBody>
          </DialogContent>
        </Dialog>

        {/* Thread */}
        <section className="flex h-[calc(100vh-16rem)] min-h-[420px] flex-col">
          <div className="card flex items-center gap-2 border-b border-border rounded-b-none px-3 py-2">
            <button className="btn-secondary rounded-[9px] px-2.5 py-1.5 text-[0.75rem] lg:hidden" onClick={() => setListOpen(true)}>
              <MessagesSquare className="size-4" />
            </button>
            {/* Mode toggle */}
            <div className="flex rounded-[10px] bg-surface-2 p-0.5">
              <button
                onClick={() => void changeMode("chat")}
                className={cn(
                  "flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                  mode === "chat" ? "bg-surface text-text shadow-sm" : "text-text-tertiary"
                )}
              >
                <MessageCircle className="size-3.5" /> {t("ai.modeChat")}
              </button>
              <button
                onClick={() => void changeMode("agent")}
                className={cn(
                  "flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-[0.75rem] font-medium transition-colors",
                  mode === "agent" ? "gradient-brand text-white shadow-sm" : "text-text-tertiary"
                )}
              >
                <Bot className="size-3.5" /> {t("ai.modeAgent")}
              </button>
            </div>
            {(modelsApi.data?.models?.length ?? 0) > 1 && (
              <select
                value={model || modelsApi.data?.current || ""}
                onChange={(e) => void changeModel(e.target.value)}
                className="ms-auto max-w-[190px] truncate rounded-[8px] border border-border bg-surface px-2 py-1.5 text-[0.75rem] text-text-secondary outline-none"
                aria-label={t("ai.model")}
              >
                {(modelsApi.data?.models ?? []).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}
          </div>

          {/* Messages */}
          <div className="card flex-1 space-y-4 overflow-y-auto rounded-t-none px-4 py-5">
            {messages.length === 0 && !streaming && (
              <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
                <span className="flex size-14 items-center justify-center rounded-[16px] gradient-brand text-white">
                  <Sparkles className="size-7" />
                </span>
                <p className="text-[0.9375rem] font-semibold text-text">{t("ai.emptyTitle")}</p>
                <p className="max-w-sm text-[0.8125rem] text-text-secondary">{t("ai.emptyDesc")}</p>
                <div className="mt-2 flex flex-wrap justify-center gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      onClick={() => setInput(prompt)}
                      className="rounded-full border border-border px-3 py-1.5 text-[0.75rem] text-text-secondary transition-colors hover:border-accent hover:text-accent"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {messages.map((m) => (
              <MessageBubble key={m.id} message={m} />
            ))}
            {streaming && (
              <>
                {streamTools.map((tool, i) => (
                  <div key={`st-${i}`} className="flex items-center gap-2 ps-10">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/30 bg-accent-soft px-2.5 py-1 text-[0.6875rem] text-accent">
                      <Wrench className="size-3 animate-pulse" />
                      {tool.name}
                    </span>
                  </div>
                ))}
                {streamText ? (
                  <MessageBubble message={{ id: "streaming", role: "assistant", content: streamText, toolName: null }} />
                ) : (
                  <div className="flex items-center gap-2 ps-10 text-[0.75rem] text-text-tertiary">
                    <span className="size-1.5 animate-pulse rounded-full bg-accent" />
                    {t("ai.thinking")}
                  </div>
                )}
              </>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Composer */}
          <div className="card rounded-t-none border-t border-border px-3 py-3">
            {!configured && (
              <div className="mb-2 flex items-center gap-2 rounded-[10px] bg-warning-soft px-3 py-2 text-[0.75rem] text-warning">
                <Settings2 className="size-3.5" />
                {t("ai.setupNotice")}{" "}
                <Link href="/settings" className="font-medium underline">
                  {t("ai.openSettings")}
                </Link>
              </div>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void send();
                  }
                }}
                rows={1}
                placeholder={t("ai.placeholder")}
                className="max-h-32 min-h-[42px] flex-1 resize-none rounded-[12px] border border-border bg-surface-2 px-3.5 py-2.5 text-[0.8125rem] text-text outline-none transition-colors focus:border-accent"
              />
              {streaming ? (
                <Button variant="secondary" className="shrink-0" onClick={() => abortRef.current?.abort()}>
                  <Square /> {t("ai.stop")}
                </Button>
              ) : (
                <Button className="shrink-0" disabled={!input.trim()} onClick={() => void send()}>
                  <Send /> {t("ai.send")}
                </Button>
              )}
            </div>
          </div>
        </section>
      </div>
      )}
    </>
  );
}
