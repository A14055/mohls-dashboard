import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Activity, Bell } from "lucide-react";
import { api } from "@/core/api";
import { formatRelative } from "@/core/utils";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

export function TopbarActivityMenu() {
  const { data, isLoading } = useQuery({
    queryKey: ["activity", "topbar"],
    queryFn: api.activity,
    staleTime: 30_000,
  });

  const recent = (data ?? []).slice(0, 8);
  const hasItems = recent.length > 0;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border bg-background text-muted-foreground hover:text-foreground transition-colors"
          aria-label="سجل النشاط"
        >
          <Bell className="h-4 w-4" />
          {hasItems ? (
            <span
              className="absolute top-2 end-2 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
              aria-hidden
            />
          ) : null}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-80 rtl:text-right">
        <DropdownMenuLabel className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-primary" />
          آخر النشاطات
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        {isLoading ? (
          <p className="px-3 py-4 text-xs text-muted-foreground">جاري التحميل…</p>
        ) : recent.length === 0 ? (
          <p className="px-3 py-4 text-xs text-muted-foreground">لا توجد نشاطات مسجلة بعد.</p>
        ) : (
          recent.map((a) => (
            <DropdownMenuItem key={a.id} className="flex flex-col items-start gap-0.5 py-2.5" disabled>
              <span className="text-xs leading-snug">
                <span className="font-semibold text-foreground">{a.admin}</span>
                {" · "}
                <span className="text-primary">{a.action}</span>
              </span>
              <span className="text-[11px] text-muted-foreground truncate w-full">
                {a.entityName} · {formatRelative(a.time)}
              </span>
            </DropdownMenuItem>
          ))
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link to="/activity" className="w-full cursor-pointer justify-center font-semibold text-primary">
            عرض سجل النشاط الكامل
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
