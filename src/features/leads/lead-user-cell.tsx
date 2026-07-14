import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { Lead } from "@/core/types";

/**
 * Leads table: avatar + primary/secondary identity lines (RTL-friendly).
 * Guest leads: neutral badge only — no UUIDs or placeholder emails.
 */
export function LeadUserCell({ lead }: { lead: Lead }) {
  const d = lead.userDisplay;

  if (d.isGuest) {
    return (
      <div className="flex max-w-[min(100%,22rem)] items-center gap-3" dir="rtl">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-border/90 bg-muted/50 text-sm font-semibold text-muted-foreground shadow-inner"
          aria-hidden
        >
          ز
        </div>
        <div className="min-w-0 flex flex-col items-start gap-1.5 text-start">
          <Badge
            variant="secondary"
            className="border-border/80 bg-muted/70 font-medium text-muted-foreground"
          >
            زائر
          </Badge>
          <span className="text-xs leading-snug text-muted-foreground">بدون حساب مرتبط</span>
        </div>
      </div>
    );
  }

  return (
    <div className="flex max-w-[min(100%,22rem)] items-center gap-3" dir="rtl">
      <div
        className={cn(
          "flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-bold tabular-nums text-primary-foreground shadow-md",
          "bg-gradient-to-br from-primary to-primary/80",
        )}
        aria-hidden
      >
        {d.initials}
      </div>
      <div className="min-w-0 flex flex-col items-start gap-0.5 text-start">
        <span className="truncate text-sm font-semibold leading-snug text-foreground">
          {d.primary}
        </span>
        {d.secondary ? (
          <span className="truncate text-xs leading-relaxed text-muted-foreground num">
            {d.secondary}
          </span>
        ) : null}
      </div>
    </div>
  );
}
