import type { Session, User } from "@supabase/supabase-js";
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import type { AdminSelf } from "@/core/services/auth.service";
import { fetchAdminSelf, signOut as sbSignOut } from "@/core/services/auth.service";
import type { DashboardAdminRole } from "@/core/types/database";

import {
  accessTokenHasRecoveryMethod,
  clearPasswordRecoveryPending,
  isPasswordRecoveryPending,
  setPasswordRecoveryPending,
} from "@/lib/password-recovery-session";
import { getSupabase } from "@/lib/supabase";

/** [recovery]: جلسة استعادة كلمة مرور (بدون التحقق من جدول المدراء). */
export type AuthStatus = "loading" | "unauthenticated" | "ready" | "recovery";

type AdminAuthValue = {
  status: AuthStatus;
  /** Supabase user when session exists */
  session: Session | null;
  user: User | null;
  admin: AdminSelf | null;
  role: DashboardAdminRole | null;
  profileId: string | null;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AdminAuthContext = createContext<AdminAuthValue | null>(null);

export function AdminAuthProvider({ children }: { readonly children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [admin, setAdmin] = useState<AdminSelf | null>(null);

  const applySession = useCallback(async (sess: Session | null) => {
    setSession(sess);
    const u = sess?.user ?? null;
    setUser(u);
    if (!u) {
      setAdmin(null);
      setStatus("unauthenticated");
      return;
    }
    setStatus("loading");
    try {
      const recoveryFlow =
        isPasswordRecoveryPending() || accessTokenHasRecoveryMethod(sess.access_token);
      if (recoveryFlow) {
        setAdmin(null);
        setStatus("recovery");
        return;
      }
      const sb = getSupabase();
      const adminSelf = await fetchAdminSelf(sb, u.id);
      if (!adminSelf) {
        await sbSignOut(sb);
        setAdmin(null);
        setUser(null);
        setSession(null);
        setStatus("unauthenticated");
        return;
      }
      setAdmin(adminSelf);
      setStatus("ready");
    } catch {
      setAdmin(null);
      setSession(null);
      setUser(null);
      setStatus("unauthenticated");
    }
  }, []);

  const refresh = useCallback(async () => {
    try {
      const sb = getSupabase();
      const { data } = await sb.auth.getSession();
      await applySession(data.session ?? null);
    } catch (err) {
      console.error(err);
      setAdmin(null);
      setUser(null);
      setSession(null);
      setStatus("unauthenticated");
    }
  }, [applySession]);

  const signOut = useCallback(async () => {
    try {
      clearPasswordRecoveryPending();
      await sbSignOut(getSupabase());
    } catch {
      /* already logged out or missing client */
    }
    setAdmin(null);
    setUser(null);
    setSession(null);
    setStatus("unauthenticated");
  }, []);

  useEffect(() => {
    let alive = true;
    try {
      const sb = getSupabase();

      if (typeof window !== "undefined") {
        const u = new URL(window.location.href);
        if (
          u.searchParams.has("code") ||
          u.searchParams.get("type") === "recovery" ||
          u.hash.includes("type=recovery") ||
          u.hash.includes("access_token")
        ) {
          setPasswordRecoveryPending();
        }
      }

      void sb.auth.getSession().then(({ data }) => {
        if (!alive) return;
        void applySession(data.session ?? null);
      });

      const { data: sub } = sb.auth.onAuthStateChange((event, sess) => {
        if (event === "PASSWORD_RECOVERY") {
          setPasswordRecoveryPending();
        }
        void applySession(sess);
      });

      return () => {
        alive = false;
        sub.subscription.unsubscribe();
      };
    } catch (err) {
      console.error(err);
      setStatus("unauthenticated");
      return () => {
        alive = false;
      };
    }
  }, [applySession]);

  const value = useMemo<AdminAuthValue>(
    () => ({
      status,
      session,
      user,
      admin,
      role: admin?.role ?? null,
      profileId: admin?.profileId ?? null,
      refresh,
      signOut,
    }),
    [admin, refresh, session, signOut, status, user],
  );

  return <AdminAuthContext.Provider value={value}>{children}</AdminAuthContext.Provider>;
}

export function useAdminAuth(): AdminAuthValue {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) throw new Error("useAdminAuth must be used within AdminAuthProvider");
  return ctx;
}
