"use client";

import * as React from "react";
import { Bot, User, Wrench } from "lucide-react";
import { Markdown } from "@/components/wiki/markdown";
import { cn } from "@/lib/utils";

export interface ChatMessage {
  id: string;
  role: "user" | "assistant" | "tool";
  content: string;
  toolName: string | null;
}

export function MessageBubble({ message }: { message: ChatMessage }) {
  if (message.role === "tool") {
    return (
      <div className="flex items-center gap-2 ps-10">
        <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface-2 px-2.5 py-1 text-[0.6875rem] text-text-tertiary">
          <Wrench className="size-3" />
          {message.toolName}
        </span>
      </div>
    );
  }
  const isUser = message.role === "user";
  return (
    <div className={cn("flex gap-2.5", isUser && "flex-row-reverse")}>
      <span
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full",
          isUser ? "bg-accent-soft text-accent" : "gradient-brand text-white"
        )}
      >
        {isUser ? <User className="size-4" /> : <Bot className="size-4" />}
      </span>
      <div
        className={cn(
          "max-w-[min(760px,88%)] rounded-[14px] px-4 py-2.5",
          isUser
            ? "gradient-brand text-white"
            : "border border-border bg-surface text-text"
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-[0.8125rem] leading-relaxed">{message.content}</p>
        ) : (
          <div className="text-[0.8125rem] leading-relaxed [&_a]:text-accent [&_code]:rounded [&_code]:bg-surface-2 [&_code]:px-1 [&_code]:py-0.5 [&_pre]:overflow-x-auto [&_pre]:rounded-[10px] [&_pre]:bg-surface-2 [&_pre]:p-3 [&_li]:my-0.5">
            <Markdown content={message.content} />
          </div>
        )}
      </div>
    </div>
  );
}
