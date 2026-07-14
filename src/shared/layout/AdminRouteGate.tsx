import { useNavigate } from "@tanstack/react-router";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";

import type { AuthStatus } from "@/core/context/AdminAuthContext";
import { useAdminAuth } from "@/core/context/AdminAuthContext";

function FullBleedSpinner({ title }: { title: string }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-8" dir="rtl">
      <div className="flex flex-col items-center gap-3 text-center">
        <Loader2 className="h-10 w-10 animate-spin text-primary" aria-hidden />
        <p className="text-sm text-muted-foreground">{title}</p>
      </div>
    </div>
  );
}

function useRedirectUnlessReady(status: AuthStatus, skip: boolean) {
  const nav = useNavigate();
  useEffect(() => {
    if (skip) return;
    if (status === "recovery") {
      void nav({ to: "/reset-password", replace: true });
      return;
    }
    if (status === "unauthenticated") {
      void nav({ to: "/login", search: {} });
    }
  }, [nav, skip, status]);
}

/** Wraps authenticated dashboard subtree; redirects anon users to `/login`. */
export function AdminRouteGate({ children }: { readonly children: React.ReactNode }) {
  const { status } = useAdminAuth();
  useRedirectUnlessReady(status, false);

  if (status === "loading") {
    return <FullBleedSpinner title="جاري التحقق من الجلسة…" />;
  }

  if (status !== "ready") {
    return <FullBleedSpinner title="جاري التوجيه…" />;
  }

  return <>{children}</>;
}
