import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetch-all-rows";

import type { AppUser, UserStatus } from "@/core/types";

import { insertActivityLog } from "./activity.service";

export async function fetchEndUsers(sb: SupabaseClient): Promise<AppUser[]> {
  const { data: adminRows } = await sb.from("admins").select("profile_id");
  const adminIds = new Set((adminRows ?? []).map((r) => (r as { profile_id: string }).profile_id));

  const { data: profiles, error } = await sb
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(2000);

  if (error) throw error;

  const rows = (profiles ?? []).filter((p) => !adminIds.has((p as { id: string }).id));
  const userIds = rows.map((p) => (p as { id: string }).id);

  const visitMap = await countLeadsPerUser(sb, userIds);

  return rows.map((p) => mapToAppUser(p as Record<string, unknown>, visitMap));
}

export async function countLeadsPerUser(
  sb: SupabaseClient,
  userIds: string[],
): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  userIds.forEach((id) => map.set(id, 0));
  if (userIds.length === 0) return map;

  const data = await fetchAllRows<{ user_id: string | null }>((from, to) =>
    sb.from("leads").select("user_id").order("id", { ascending: true }).range(from, to),
  );
  for (const row of data) {
    const uid = (row as { user_id: string | null }).user_id;
    if (!uid || !map.has(uid)) continue;
    map.set(uid, (map.get(uid) ?? 0) + 1);
  }
  return map;
}

export function mapToAppUser(
  row: Record<string, unknown>,
  visitMap: Map<string, number>,
  flags?: { isAnonymous?: boolean },
): AppUser {
  const id = String(row.id);
  const rawStatus = typeof row.status === "string" ? row.status.toLowerCase() : "active";
  const status: UserStatus = rawStatus === "blocked" ? "blocked" : "active";

  const displayName =
    typeof row.display_name === "string" && row.display_name.length > 0
      ? row.display_name
      : typeof row.phone === "string" && row.phone.length > 0
        ? row.phone
        : typeof row.email === "string"
          ? row.email
          : "بدون اسم";

  let createdAtIso = "";
  if (typeof row.created_at === "string") createdAtIso = row.created_at;
  else createdAtIso = new Date().toISOString();

  const emailRaw = typeof row.email === "string" ? row.email.trim() : "";

  const rawRole = typeof row.role === "string" ? row.role : "";
  const profileRole: "end_user" | "office_owner" | undefined =
    rawRole === "office_owner" ? "office_owner" : rawRole === "end_user" ? "end_user" : undefined;

  const base: AppUser = {
    id,
    ...(emailRaw ? { email: emailRaw } : {}),
    name: displayName,
    phone: typeof row.phone === "string" && row.phone.length > 0 ? row.phone : "—",
    visits: visitMap.get(id) ?? 0,
    createdAt: createdAtIso,
    status,
    city: "",
    ...(profileRole !== undefined ? { profileRole } : {}),
  };
  if (flags?.isAnonymous === true) {
    return { ...base, isAnonymous: true };
  }
  return base;
}

export async function setEndUserBlocked(
  sb: SupabaseClient,
  profileId: string,
  blocked: boolean,
  actorProfileId: string,
  displayHint: string,
): Promise<void> {
  const { error } = await sb
    .from("profiles")
    .update({ status: blocked ? "blocked" : "active", updated_at: new Date().toISOString() })
    .eq("id", profileId);
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: actorProfileId,
    action: blocked ? "حظر مستخدم" : "إلغاء حظر مستخدم",
    entity_type: "profile",
    entity_id: profileId,
    entity_name: displayHint,
    metadata: { blocked },
  });
}
