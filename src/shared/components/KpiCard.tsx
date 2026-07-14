import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TrendingUp, TrendingDown } from "lucide-react";

export interface KpiCardProps {
  label: string;
  value: string | number;
  delta?: number;
  hint?: string;
  icon: LucideIcon;
  variant?: "default" | "brand";
  loading?: boolean;
}

export function KpiCard({
  label,
  value,
  delta,
  hint,
  icon: Icon,
  variant = "default",
  loading,
}: KpiCardProps) {
  const positive = (delta ?? 0) >= 0;
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-2xl border bg-card p-5 shadow-elev transition-all hover:shadow-elev-lg",
        variant === "brand"
          ? "border-transparent bg-gradient-brand text-primary-foreground"
          : "border-border",
      )}
    >
      <div className="flex items-start justify-between">
        <div className="space-y-1">
          <p
            className={cn(
              "text-xs font-medium",
              variant === "brand" ? "text-primary-foreground/80" : "text-muted-foreground",
            )}
          >
            {label}
          </p>
          {loading ? (
            <div className="h-8 w-24 animate-pulse rounded bg-foreground/10" />
          ) : (
            <p className="text-2xl font-bold tracking-tight num">
              {typeof value === "number" ? value.toLocaleString("en-US") : value}
            </p>
          )}
          {hint && (
            <p
              className={cn(
                "text-[11px]",
                variant === "brand" ? "text-primary-foreground/70" : "text-muted-foreground",
              )}
            >
              {hint}
            </p>
          )}
        </div>
        <div
          className={cn(
            "flex h-10 w-10 items-center justify-center rounded-xl",
            variant === "brand"
              ? "bg-white/15 text-primary-foreground"
              : "bg-primary/10 text-primary",
          )}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
      {delta !== undefined && (
        <div
          className={cn(
            "mt-4 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium",
            variant === "brand"
              ? "bg-white/15 text-primary-foreground"
              : positive
                ? "bg-success/10 text-success"
                : "bg-destructive/10 text-destructive",
          )}
        >
          {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
          <span className="num">
            {positive ? "+" : ""}
            {delta}%
          </span>
          <span className={cn("opacity-70", variant === "brand" ? "" : "text-muted-foreground")}>
            هذا الأسبوع
          </span>
        </div>
      )}
    </div>
  );
}
