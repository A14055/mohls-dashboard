import { Link, useRouterState } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { LucideIcon } from "lucide-react";
import {
  LayoutDashboard,
  Users,
  Building2,
  ShieldCheck,
  MessageSquare,
  Activity,
  Settings,
  UserCog,
  Sparkles,
  ChevronsRight,
  ImageIcon,
  Layers,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useMemo, useState } from "react";
import { api } from "@/core/api";
import { toast } from "sonner";

type NavItemDef = Readonly<{ to: string; label: string; icon: LucideIcon; exact?: boolean }>;

type NavGroupDef = Readonly<{ group: string; items: readonly NavItemDef[] }>;

export function AppSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  const path = useRouterState({ select: (s) => s.location.pathname });

  const { data: kpi } = useQuery({ queryKey: ["kpi"], queryFn: api.kpi, staleTime: 30_000 });
  const pending = kpi?.pendingApprovals ?? 0;

  const NAV = useMemo(
    (): readonly NavGroupDef[] => [
      {
        group: "نظرة عامة",
        items: [{ to: "/", label: "لوحة التحكم", icon: LayoutDashboard, exact: true }],
      },
      {
        group: "الإدارة",
        items: [
          { to: "/offices", label: "المكاتب", icon: Building2 },
          { to: "/approvals", label: "اعتماد المكاتب", icon: ShieldCheck },
          { to: "/users", label: "المستخدمون", icon: Users },
          { to: "/leads", label: "الـ Leads", icon: MessageSquare },
        ],
      },
      {
        group: "التشغيل والمحتوى",
        items: [
          { to: "/banners", label: "البنرات", icon: ImageIcon },
          { to: "/catalog", label: "الكتالوج", icon: Layers },
        ],
      },
      {
        group: "النظام",
        items: [
          { to: "/activity", label: "سجل النشاط", icon: Activity },
          { to: "/admins", label: "المدراء والصلاحيات", icon: UserCog },
          { to: "/settings", label: "الإعدادات", icon: Settings },
        ],
      },
    ],
    [],
  );

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-screen shrink-0 flex-col border-s border-sidebar-border bg-sidebar text-sidebar-foreground transition-all duration-200 lg:flex",
        collapsed ? "w-[76px]" : "w-[260px]",
      )}
    >
      <div className="flex h-16 items-center justify-between gap-2 px-4 border-b border-sidebar-border">
        <Link to="/" className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-brand text-primary-foreground shadow-glow">
            <Sparkles className="h-[18px] w-[18px]" strokeWidth={2.4} />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-sm font-bold tracking-tight">مهلة لينك</div>
              <div className="text-[10px] text-sidebar-foreground/60">لوحة الإدارة</div>
            </div>
          )}
        </Link>
        <button
          type="button"
          onClick={() => setCollapsed((c) => !c)}
          className="flex h-8 w-8 items-center justify-center rounded-lg text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-foreground"
          aria-label="طي القائمة"
        >
          <ChevronsRight
            className={cn("h-4 w-4 transition-transform", collapsed && "rotate-180")}
          />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4">
        {NAV.map((group) => (
          <div key={group.group} className="mb-5">
            {!collapsed && (
              <div className="px-3 pb-2 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/45">
                {group.group}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const active = item.exact
                  ? path === item.to
                  : path === item.to || path.startsWith(`${item.to}/`);
                const Icon = item.icon;
                const showPending = item.to === "/approvals" && pending > 0;
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      className={cn(
                        "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-all",
                        active
                          ? "bg-sidebar-accent text-sidebar-foreground shadow-sm"
                          : "text-sidebar-foreground/75 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                      )}
                    >
                      {active && (
                        <span className="absolute end-0 top-1/2 h-6 w-1 -translate-y-1/2 rounded-s-full bg-sidebar-primary" />
                      )}
                      <Icon
                        className={cn(
                          "h-[18px] w-[18px] shrink-0",
                          active && "text-sidebar-primary",
                        )}
                      />
                      {!collapsed && (
                        <>
                          <span className="flex-1 truncate">{item.label}</span>
                          {showPending ? (
                            <span className="rounded-full bg-sidebar-primary/20 px-1.5 py-0.5 text-[10px] font-bold text-sidebar-primary num">
                              {pending}
                            </span>
                          ) : null}
                        </>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {!collapsed && (
        <div className="m-3 rounded-xl bg-gradient-brand p-4 text-primary-foreground shadow-glow">
          <div className="text-xs font-semibold">الترقية للنسخة Pro</div>
          <p className="mt-1 text-[11px] text-primary-foreground/85">
            تقارير متقدمة وتنبيهات مخصصة.
          </p>
          <button
            type="button"
            className="mt-3 w-full rounded-lg bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur hover:bg-white/25 transition"
            onClick={() => toast.message("ميزات Pro قيد التطوير.")}
          >
            معرفة المزيد
          </button>
        </div>
      )}
    </aside>
  );
}
