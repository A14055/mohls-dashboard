import type { SupabaseClient } from "@supabase/supabase-js";

import type { ActivityLog } from "@/core/types";

import type { ActivityLogRow } from "@/core/types/database";

export async function fetchActivityLogs(
  sb: SupabaseClient,
  limit = 200,
): Promise<ActivityLogRow[]> {
  const { data, error } = await sb
    .from("activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as ActivityLogRow[];
}

export async function fetchActivityMapped(sb: SupabaseClient): Promise<ActivityLog[]> {
  const rows = await fetchActivityLogs(sb, 250);
  const ids = [...new Set(rows.map((r) => r.actor_id).filter((x): x is string => !!x))];
  let nameById = new Map<string, string>();
  if (ids.length > 0) {
    const { data: profs } = await sb.from("profiles").select("id, display_name").in("id", ids);
    nameById = new Map(
      (profs ?? []).map((p) => [
        (p as { id: string }).id,
        (p as { display_name?: string }).display_name ?? "—",
      ]),
    );
  }
  return rows.map((r) => ({
    id: r.id,
    admin: r.actor_id ? (nameById.get(r.actor_id) ?? "—") : "نظام",
    action: r.action,
    entity: r.entity_type,
    entityName: r.entity_name ?? "—",
    time: r.created_at,
    ip: r.ip_address ?? "—",
  }));
}

export async function insertActivityLog(
  sb: SupabaseClient,
  row: {
    actor_id: string;
    action: string;
    entity_type: string;
    entity_id?: string | null;
    entity_name?: string | null;
    metadata?: Record<string, unknown>;
  },
): Promise<void> {
  const { error } = await sb.from("activity_logs").insert({
    actor_id: row.actor_id,
    action: row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id ?? null,
    entity_name: row.entity_name ?? null,
    metadata: row.metadata ?? {},
  });
  if (error) throw error;
}
