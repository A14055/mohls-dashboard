import type { SupabaseClient } from "@supabase/supabase-js";

import type { Admin, AdminRole } from "@/core/types";

import { insertActivityLog } from "./activity.service";

export async function fetchAdminDirectory(sb: SupabaseClient): Promise<Admin[]> {
  const { data: flat, error } = await sb
    .from("admins")
    .select("*")
    .order("created_at", { ascending: true });
  if (error) throw error;

  const ids = (flat ?? []).map((r) => (r as { profile_id: string }).profile_id);
  if (ids.length === 0) return [];

  const { data: profiles, error: e2 } = await sb.from("profiles").select("*").in("id", ids);
  if (e2) throw e2;
  const byId = new Map((profiles ?? []).map((p) => [(p as { id: string }).id, p]));

  return (flat ?? []).map((row) => {
    const r = row as {
      profile_id: string;
      role: AdminRole;
      active: boolean;
      last_active_at: string | null;
      created_at?: string;
    };
    const prof = byId.get(r.profile_id) as { display_name?: string; email?: string } | undefined;
    return {
      id: r.profile_id,
      name: prof?.display_name ?? "—",
      email: prof?.email ?? "—",
      role: r.role,
      lastActive: r.last_active_at ?? r.created_at ?? new Date().toISOString(),
      status: r.active ? "active" : "disabled",
    } satisfies Admin;
  });
}

export async function fetchProfilesWithoutAdmin(
  sb: SupabaseClient,
): Promise<{ id: string; display_name: string | null; email: string | null }[]> {
  const [{ data: adminRows }, { data: profiles, error }] = await Promise.all([
    sb.from("admins").select("profile_id"),
    sb
      .from("profiles")
      .select("id,display_name,email")
      .order("created_at", { ascending: false })
      .limit(500),
  ]);
  if (error) throw error;
  const taken = new Set((adminRows ?? []).map((a) => (a as { profile_id: string }).profile_id));
  return (profiles ?? [])
    .map((p) => p as { id: string; display_name: string | null; email: string | null })
    .filter((p) => !taken.has(p.id));
}

export async function insertAdminMembership(
  sb: SupabaseClient,
  profileId: string,
  role: AdminRole,
  actorProfileId: string,
): Promise<void> {
  const { error } = await sb.from("admins").insert({
    profile_id: profileId,
    role,
    active: true,
    invited_at: null,
    last_active_at: null,
  });
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: actorProfileId,
    action: "إضافة مدير لوحة",
    entity_type: "admin",
    entity_id: profileId,
    entity_name: profileId,
    metadata: { role },
  });
}

export async function setAdminMembershipActive(
  sb: SupabaseClient,
  profileId: string,
  active: boolean,
  actorProfileId: string,
): Promise<void> {
  const { error } = await sb.from("admins").update({ active }).eq("profile_id", profileId);
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: actorProfileId,
    action: active ? "تفعيل مدير" : "تعطيل مدير",
    entity_type: "admin",
    entity_id: profileId,
    entity_name: profileId,
    metadata: { active },
  });
}

export async function updateAdminMembershipRole(
  sb: SupabaseClient,
  profileId: string,
  role: AdminRole,
  actorProfileId: string,
): Promise<void> {
  const { error } = await sb.from("admins").update({ role }).eq("profile_id", profileId);
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: actorProfileId,
    action: "تعديل دور مدير",
    entity_type: "admin",
    entity_id: profileId,
    entity_name: profileId,
    metadata: { role },
  });
}
