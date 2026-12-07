import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] text-[0.8125rem] font-medium transition-all duration-150 select-none disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "gradient-brand text-white shadow-[0_1px_0_rgba(255,255,255,0.14)_inset,0_2px_8px_rgba(217,44,56,0.28)] hover:shadow-[0_8px_24px_-6px_rgba(217,44,56,0.55)] hover:-translate-y-[1px] active:translate-y-0",
        secondary:
          "bg-surface text-text border border-border hover:bg-surface-2 hover:border-border-strong hover:-translate-y-[1px] shadow-[0_1px_2px_rgba(16,17,20,0.04)]",
        ghost: "text-text-secondary hover:text-text hover:bg-surface-2",
        destructive:
          "bg-danger text-white shadow-sm hover:bg-danger hover:shadow-[0_8px_24px_-6px_rgba(229,72,77,0.5)] hover:-translate-y-[1px]",
        outline:
          "border border-border-strong bg-transparent text-text hover:bg-surface-2",
        soft: "bg-accent-soft text-accent-soft-text hover:opacity-85",
        link: "text-accent underline-offset-4 hover:underline",
      },
      size: {
        sm: "h-7 px-2.5 text-xs [&_svg]:size-3.5",
        md: "h-8.5 px-3.5 [&_svg]:size-4",
        lg: "h-10 px-5 text-sm [&_svg]:size-4.5",
        icon: "h-8.5 w-8.5 [&_svg]:size-4",
        iconSm: "h-7 w-7 [&_svg]:size-3.5",
      },
    },
    defaultVariants: {
      variant: "primary",
      size: "md",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean;
  loading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, loading = false, children, disabled, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    // Radix Slot requires exactly one element child — render the spinner only
    // for real buttons, never when the component is used "asChild".
    const content = asChild ? (
      children
    ) : (
      <>
        {loading && <Spinner className="size-3.5" />}
        {children}
      </>
    );
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || loading}
        {...props}
      >
        {content}
      </Comp>
    );
  }
);
Button.displayName = "Button";

export { Button, buttonVariants };
