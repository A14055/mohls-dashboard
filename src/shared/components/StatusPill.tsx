import { cn } from "@/lib/utils";
import type { OfficeStatus } from "@/core/types";

const MAP: Record<string, { label: string; cls: string; dot: string }> = {
  approved: {
    label: "معتمد",
    cls: "bg-success/10 text-success border-success/20",
    dot: "bg-success",
  },
  active: { label: "نشط", cls: "bg-success/10 text-success border-success/20", dot: "bg-success" },
  pending_review: {
    label: "بانتظار المراجعة",
    cls: "bg-info/10 text-info border-info/20",
    dot: "bg-info",
  },
  in_review: { label: "قيد المراجعة", cls: "bg-info/10 text-info border-info/20", dot: "bg-info" },
  submitted: { label: "مُرسل", cls: "bg-info/10 text-info border-info/20", dot: "bg-info" },
  changes_requested: {
    label: "تعديلات مطلوبة",
    cls: "bg-warning/15 text-warning-foreground border-warning/30",
    dot: "bg-warning",
  },
  draft: {
    label: "مسودة",
    cls: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  },
  rejected: {
    label: "مرفوض",
    cls: "bg-destructive/10 text-destructive border-destructive/20",
    dot: "bg-destructive",
  },
  suspended: {
    label: "موقوف",
    cls: "bg-destructive/10 text-destructive border-destructive/20",
    dot: "bg-destructive",
  },
  blocked: {
    label: "محظور",
    cls: "bg-destructive/10 text-destructive border-destructive/20",
    dot: "bg-destructive",
  },
  invited: {
    label: "بانتظار القبول",
    cls: "bg-warning/15 text-warning-foreground border-warning/30",
    dot: "bg-warning",
  },
  disabled: {
    label: "معطّل",
    cls: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  },
};

export function StatusPill({
  status,
  className,
}: {
  status: OfficeStatus | string;
  className?: string;
}) {
  const m = MAP[status] ?? {
    label: status,
    cls: "bg-muted text-muted-foreground border-border",
    dot: "bg-muted-foreground",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium",
        m.cls,
        className,
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", m.dot)} />
      {m.label}
    </span>
  );
}
