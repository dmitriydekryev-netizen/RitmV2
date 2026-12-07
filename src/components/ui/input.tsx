import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  error?: boolean;
  icon?: React.ReactNode;
}

const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ className, error, icon, type = "text", ...props }, ref) => {
    return (
      <div className="relative flex items-center w-full">
        {icon && (
          <span className="absolute left-3 text-text-tertiary pointer-events-none [&_svg]:size-4">
            {icon}
          </span>
        )}
        <input
          type={type}
          ref={ref}
          className={cn(
            "flex h-9 w-full rounded-[8px] border bg-surface px-3 py-1 text-[0.8125rem] text-text shadow-sm transition-colors",
            "placeholder:text-text-tertiary",
            "hover:border-border-strong",
            "focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/22",
            "disabled:cursor-not-allowed disabled:opacity-55 disabled:bg-surface-2",
            error ? "border-danger focus:border-danger focus:ring-danger/22" : "border-border",
            icon && "pl-9",
            className
          )}
          {...props}
        />
      </div>
    );
  }
);
Input.displayName = "Input";

const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "flex min-h-20 w-full rounded-[8px] border border-border bg-surface px-3 py-2 text-[0.8125rem] text-text shadow-sm transition-colors",
        "placeholder:text-text-tertiary",
        "hover:border-border-strong",
        "focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/22",
        "disabled:cursor-not-allowed disabled:opacity-55",
        className
      )}
      {...props}
    />
  )
);
Textarea.displayName = "Textarea";

export { Input, Textarea };
