import type { Session, SupabaseClient } from "@supabase/supabase-js";

import { dashboardPasswordResetRedirectUrlClient } from "@/core/auth/dashboard-auth-urls";
import type { DashboardAdminRole, ProfileRow } from "@/core/types/database";

export type AdminSelf = {
  profileId: string;
  role: DashboardAdminRole;
  profile: ProfileRow;
};

export async function signInWithEmail(
  sb: SupabaseClient,
  email: string,
  password: string,
): Promise<Session | null> {
  const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
  if (error) throw error;
  return data.session;
}

export async function signOut(sb: SupabaseClient): Promise<void> {
  await sb.auth.signOut();
}

export async function requestPasswordReset(sb: SupabaseClient, email: string): Promise<void> {
  const redirectTo = dashboardPasswordResetRedirectUrlClient();
  const { error } = await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo });
  if (error) throw error;
}

export async function recordAdminLoginTouch(sb: SupabaseClient, profileId: string): Promise<void> {
  await sb
    .from("admins")
    .update({ last_active_at: new Date().toISOString() })
    .eq("profile_id", profileId)
    .eq("active", true);
}

export async function fetchAdminSelf(
  sb: SupabaseClient,
  userId: string,
): Promise<AdminSelf | null> {
  const { data: adm, error: e1 } = await sb
    .from("admins")
    .select("*")
    .eq("profile_id", userId)
    .eq("active", true)
    .maybeSingle();
  if (e1) throw e1;
  const row = adm as { active?: boolean; role?: DashboardAdminRole } | null;
  if (!row?.active || !row.role) return null;

  const { data: prof, error: e2 } = await sb
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .maybeSingle();
  if (e2) throw e2;
  if (!prof) return null;

  return {
    profileId: userId,
    role: row.role,
    profile: prof as ProfileRow,
  };
}
