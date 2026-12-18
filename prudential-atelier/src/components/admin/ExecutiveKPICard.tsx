import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface ExecutiveKPICardProps {
  label: string;
  value: string;
  trend?: string;
  trendUp?: boolean | null;
  icon: LucideIcon;
  iconBg: string;
  className?: string;
}

export function ExecutiveKPICard({
  label,
  value,
  trend,
  trendUp,
  icon: Icon,
  iconBg,
  className,
}: ExecutiveKPICardProps) {
  return (
    <div className={cn("calm-ops-kpi min-h-[112px]", className)}>
      <div className="flex w-full items-start justify-between gap-3">
        <span className="calm-ops-kpi-label">{label}</span>
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-full", iconBg)} aria-hidden>
          <Icon className="h-4 w-4 text-text-mid" strokeWidth={1.5} />
        </span>
      </div>
      <span className="calm-ops-kpi-value mt-1">{value}</span>
      {trend ? (
        <span
          className={cn(
            "font-sans text-13px",
            trendUp === true && "text-success",
            trendUp === false && "text-wine",
            trendUp == null && "text-text-mid",
          )}
        >
          {trendUp === true ? "↑ " : trendUp === false ? "↓ " : ""}
          {trend}
        </span>
      ) : null}
    </div>
  );
}
