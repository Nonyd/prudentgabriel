import { cn } from "@/lib/utils";

type BadgeVariant = "wine" | "gold" | "success" | "outline-gold" | "outline-wine" | "grey" | "accent";
type BadgeSize = "sm" | "md";

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: BadgeSize;
  className?: string;
}

const variantClasses: Record<BadgeVariant, string> = {
  wine: "bg-olive text-white",
  gold: "bg-charcoal text-white",
  success: "bg-success text-bg-page",
  "outline-gold": "border border-gold bg-transparent text-gold",
  "outline-wine": "border border-olive bg-transparent text-olive",
  grey: "bg-sand/30 text-text-mid",
  accent: "border border-lightbr/40 bg-[#442913]/80 font-sans text-9px font-semibold uppercase tracking-[0.14em] text-[#f7f2ec]",
};

const sizeClasses: Record<BadgeSize, string> = {
  sm: "px-2 py-0.5 text-9px tracking-[0.1em]",
  md: "px-2.5 py-0.5 text-10px tracking-[0.12em]",
};

export function Badge({ children, variant = "wine", size = "md", className }: BadgeProps) {
  return (
    <span
      data-ui="badge"
      data-variant={variant}
      className={cn(
        "inline-flex items-center font-label uppercase",
        sizeClasses[size],
        variantClasses[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}
