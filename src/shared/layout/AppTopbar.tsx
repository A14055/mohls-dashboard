import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { ChevronLeft, LogOut, Menu } from "lucide-react";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import { TopbarActivityMenu } from "@/shared/layout/TopbarActivityMenu";
import { TopbarSearch } from "@/shared/layout/TopbarSearch";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
const TITLES: Record<string, string> = {
  "/": "لوحة التحكم",
  "/users": "المستخدمون",
  "/offices": "المكاتب",
  "/approvals": "اعتماد المكاتب",
  "/leads": "الـ Leads",
  "/activity": "سجل النشاط",
  "/admins": "المدراء والصلاحيات",
  "/settings": "الإعدادات",
};

const CRUMBS: Record<string, { label: string; to: string }[]> = {
  "/": [{ label: "الرئيسية", to: "/" }],
  "/users": [
    { label: "الرئيسية", to: "/" },
    { label: "المستخدمون", to: "/users" },
  ],
  "/offices": [
    { label: "الرئيسية", to: "/" },
    { label: "المكاتب", to: "/offices" },
  ],
  "/approvals": [
    { label: "الرئيسية", to: "/" },
    { label: "اعتماد المكاتب", to: "/approvals" },
  ],
  "/leads": [
    { label: "الرئيسية", to: "/" },
    { label: "الـ Leads", to: "/leads" },
  ],
  "/activity": [
    { label: "الرئيسية", to: "/" },
    { label: "سجل النشاط", to: "/activity" },
  ],
  "/admins": [
    { label: "الرئيسية", to: "/" },
    { label: "الصلاحيات", to: "/admins" },
  ],
  "/settings": [
    { label: "الرئيسية", to: "/" },
    { label: "الإعدادات", to: "/settings" },
  ],
};

const ROLE_UI: Record<string, string> = {
  super_admin: "مدير عام",
  moderator: "مشرف",
  viewer: "مراقب",
};

function initialsFrom(name: string, email: string | null | undefined): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0]![0]}${parts[1]![0]}`.toUpperCase();
  if (parts.length === 1 && parts[0]!.length >= 2) return parts[0]!.slice(0, 2).toUpperCase();
  const e = email?.split("@")[0] ?? "?";
  return e.slice(0, 2).toUpperCase();
}

export function AppTopbar() {
  const path = useRouterState({ select: (s) => s.location.pathname });
  const nav = useNavigate();
  const title = TITLES[path] ?? "لوحة التحكم";
  const crumbs = CRUMBS[path] ?? CRUMBS["/"];
  const { admin, role, signOut } = useAdminAuth();

  const display = admin?.profile.display_name?.trim() || admin?.profile.email || "مدير";
  const email = admin?.profile.email ?? "";
  const initials = initialsFrom(display, email);

  async function onLogout() {
    await signOut();
    await nav({ to: "/login", replace: true });
  }

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-card/80 backdrop-blur-xl">
      <div className="flex h-16 items-center gap-4 px-6">
        <button
          type="button"
          className="flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
          aria-label="القائمة"
        >
          <Menu className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1">
          <h1 className="truncate text-lg font-bold text-foreground">{title}</h1>
          <nav className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
            {crumbs.map((c, i) => (
              <div key={c.to + i} className="flex items-center gap-1.5">
                {i > 0 && <ChevronLeft className="h-3 w-3 opacity-50" />}
                {i === crumbs.length - 1 ? (
                  <span className="text-foreground font-medium">{c.label}</span>
                ) : (
                  <Link to={c.to} className="hover:text-foreground transition-colors">
                    {c.label}
                  </Link>
                )}
              </div>
            ))}
          </nav>
        </div>

        <div className="hidden md:block">
          <TopbarSearch />
        </div>

        <TopbarActivityMenu />

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button
              type="button"
              className="flex items-center gap-3 rounded-xl border border-border bg-background px-3 py-1.5 hover:bg-muted/40 transition-colors"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-brand text-xs font-bold text-primary-foreground">
                {initials}
              </div>
              <div className="hidden text-end sm:block">
                <div className="text-xs font-semibold text-foreground">{display}</div>
                <div className="text-[10px] text-muted-foreground">
                  {role ? (ROLE_UI[role] ?? role) : "—"}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" sideOffset={10} className="w-52 rtl:text-right">
            <DropdownMenuLabel className="font-normal space-y-0.5">
              <span className="block text-xs text-muted-foreground">الجلسة</span>
              <span className="block text-sm font-semibold truncate" dir="ltr">
                {email}
              </span>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive"
              onClick={() => void onLogout()}
            >
              <LogOut className="me-2 h-4 w-4" /> خروج
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  );
}
