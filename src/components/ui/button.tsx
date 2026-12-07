import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { Spinner } from "./spinner";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-[8px] text-[0.8125rem] font-medium transition-all duration-150 select-none disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-accent-contrast shadow-sm hover:bg-accent-hover",
        secondary:
          "bg-surface text-text border border-border hover:bg-surface-2 hover:border-border-strong",
        ghost: "text-text-secondary hover:text-text hover:bg-surface-2",
        destructive:
          "bg-danger text-white shadow-sm hover:opacity-90",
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
