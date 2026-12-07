"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cn, initials } from "@/lib/utils";

export function Avatar({
  className,
  name,
  src,
  ...props
}: React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root> & {
  name?: string;
  src?: string | null;
}) {
  return (
    <AvatarPrimitive.Root
      className={cn(
        "relative flex size-8 shrink-0 overflow-hidden rounded-full bg-accent-soft select-none",
        className
      )}
      {...props}
    >
      {src ? (
        <AvatarPrimitive.Image src={src} alt={name ?? "avatar"} className="size-full object-cover" />
      ) : null}
      <AvatarPrimitive.Fallback
        className="flex size-full items-center justify-center text-[0.6875rem] font-semibold text-accent-soft-text"
        delayMs={src ? 400 : 0}
      >
        {initials(name ?? "?")}
      </AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  );
}

export function AvatarStack({
  users: people,
  max = 4,
  size = "size-7",
}: {
  users: Array<{ id: string; name: string; avatar?: string | null }>;
  max?: number;
  size?: string;
}) {
  const visible = people.slice(0, max);
  const rest = people.length - visible.length;
  return (
    <div className="flex items-center -space-x-1.5">
      {visible.map((u) => (
        <Avatar key={u.id} name={u.name} src={u.avatar} className={cn(size, "ring-2 ring-surface")} />
      ))}
      {rest > 0 && (
        <div
          className={cn(
            size,
            "flex items-center justify-center rounded-full bg-surface-3 text-[0.625rem] font-medium text-text-secondary ring-2 ring-surface"
          )}
        >
          +{rest}
        </div>
      )}
    </div>
  );
}
