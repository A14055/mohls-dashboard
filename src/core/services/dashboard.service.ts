import type { SupabaseClient } from "@supabase/supabase-js";

import { fetchAllRows, riyadhDateKey, riyadhStartOfDay } from "./fetch-all-rows";

const MODERATION_ACTIONS = [
  "اعتماد مكتب",
  "رفض مكتب",
  "طلب تعديلات على مكتب",
  "تعليق مكتب",
] as const;

/** Day buckets follow Riyadh time so "today" and chart days match the admin's calendar. */
function utcDateKey(isoTs: string): string {
  return riyadhDateKey(isoTs);
}

/** Lead aggregates for dashboard charts */
export async function fetchLeadTrend(
  sb: SupabaseClient,
  days = 14,
): Promise<{ day: string; leads: number }[]> {
  const anchor = riyadhStartOfDay(days - 1);

  const data = await fetchAllRows<{ created_at?: string }>((from, to) =>
    sb
      .from("leads")
      .select("created_at")
      .gte("created_at", anchor.toISOString())
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor.getTime() + i * 24 * 60 * 60 * 1000);
    buckets[utcDateKey(d.toISOString())] = 0;
  }

  for (const row of data ?? []) {
    const dt = utcDateKey((row as { created_at?: string }).created_at ?? "");
    if (!dt) continue;
    if (Object.prototype.hasOwnProperty.call(buckets, dt)) buckets[dt] += 1;
    else buckets[dt] = (buckets[dt] ?? 0) + 1;
  }

  return Object.keys(buckets)
    .sort()
    .map((key) => ({
      day: new Date(`${key}T12:00:00Z`).toLocaleDateString("ar-SA-u-ca-gregory", {
        month: "short",
        day: "numeric",
      }),
      leads: buckets[key] ?? 0,
    }));
}

/** Office creation cadence — proxy for catalogue growth */
export async function fetchOfficesGrowth(
  sb: SupabaseClient,
  days = 14,
): Promise<{ day: string; offices: number }[]> {
  const anchor = riyadhStartOfDay(days - 1);

  const data = await fetchAllRows<{ created_at?: string }>((from, to) =>
    sb
      .from("offices")
      .select("created_at")
      .gte("created_at", anchor.toISOString())
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor.getTime() + i * 24 * 60 * 60 * 1000);
    buckets[utcDateKey(d.toISOString())] = 0;
  }

  for (const row of data ?? []) {
    const dt = utcDateKey((row as { created_at?: string }).created_at ?? "");
    if (!dt) continue;
    if (Object.prototype.hasOwnProperty.call(buckets, dt)) buckets[dt] += 1;
    else buckets[dt] = (buckets[dt] ?? 0) + 1;
  }

  return Object.keys(buckets)
    .sort()
    .map((key) => ({
      day: new Date(`${key}T12:00:00Z`).toLocaleDateString("ar-SA-u-ca-gregory", {
        month: "short",
        day: "numeric",
      }),
      offices: buckets[key] ?? 0,
    }));
}

export async function fetchApprovalActivityTrend(
  sb: SupabaseClient,
  days = 14,
): Promise<{ day: string; reviews: number }[]> {
  const anchor = riyadhStartOfDay(days - 1);

  const data = await fetchAllRows<{ created_at?: string }>((from, to) =>
    sb
      .from("activity_logs")
      .select("created_at,action")
      .gte("created_at", anchor.toISOString())
      .in("action", [...MODERATION_ACTIONS])
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .range(from, to),
  );

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor.getTime() + i * 24 * 60 * 60 * 1000);
    buckets[utcDateKey(d.toISOString())] = 0;
  }

  for (const row of data ?? []) {
    const dt = utcDateKey((row as { created_at?: string }).created_at ?? "");
    if (!dt) continue;
    if (Object.prototype.hasOwnProperty.call(buckets, dt)) buckets[dt] += 1;
    else buckets[dt] = (buckets[dt] ?? 0) + 1;
  }

  return Object.keys(buckets)
    .sort()
    .map((key) => ({
      day: new Date(`${key}T12:00:00Z`).toLocaleDateString("ar-SA-u-ca-gregory", {
        month: "short",
        day: "numeric",
      }),
      reviews: buckets[key] ?? 0,
    }));
}

export async function fetchTopOfficeLeads(
  sb: SupabaseClient,
  topN = 5,
): Promise<{ name: string; leads: number }[]> {
  // Only office_id is read per lead (half the bytes); names come from the small offices table.
  // leads.office_id has ON DELETE CASCADE, so every counted office still exists.
  const data = await fetchAllRows<{ office_id: string }>((from, to) =>
    sb.from("leads").select("office_id").order("id", { ascending: true }).range(from, to),
  );
  const counts = new Map<string, number>();
  for (const row of data) {
    if (!row.office_id) continue;
    counts.set(row.office_id, (counts.get(row.office_id) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, topN);
  if (top.length === 0) return [];
  const { data: offices, error } = await sb
    .from("offices")
    .select("id, name")
    .in(
      "id",
      top.map(([id]) => id),
    );
  if (error) throw error;
  const names = new Map(
    (offices ?? []).map((o) => [(o as { id: string }).id, (o as { name: string }).name]),
  );
  return top.map(([id, leads]) => ({ name: names.get(id) ?? "—", leads }));
}

export async function fetchDashboardCounts(sb: SupabaseClient): Promise<{
  totalUsers: number;
  totalOffices: number;
  totalLeads: number;
  whatsappLeads: number;
  phoneLeads: number;
  todayLeads: number;
  pendingApprovals: number;
  topOffice: { name: string; leads: number };
}> {
  const [profRes, offRes, leadsRes, waRes, phRes] = await Promise.all([
    sb.from("profiles").select("id", { count: "exact", head: true }),
    sb.from("offices").select("id", { count: "exact", head: true }),
    sb.from("leads").select("id", { count: "exact", head: true }),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("contact_type", "whatsapp"),
    sb.from("leads").select("id", { count: "exact", head: true }).eq("contact_type", "phone"),
  ]);

  if (profRes.error) throw profRes.error;
  if (offRes.error) throw offRes.error;
  if (leadsRes.error) throw leadsRes.error;
  if (waRes.error) throw waRes.error;
  if (phRes.error) throw phRes.error;

  const startDay = riyadhStartOfDay(0);
  const { count: todayLeadsCount, error: eToday } = await sb
    .from("leads")
    .select("id", { count: "exact", head: true })
    .gte("created_at", startDay.toISOString());
  if (eToday) throw eToday;

  const { count: pendingCountRes, error: ePending } = await sb
    .from("offices")
    .select("id", { count: "exact", head: true })
    .in("moderation_status", ["submitted", "pending_review"]);
  if (ePending) throw ePending;

  const top = await fetchTopOfficeLeads(sb, 1);
  const topOffice = top[0] ?? { name: "—", leads: 0 };

  return {
    totalUsers: profRes.count ?? 0,
    totalOffices: offRes.count ?? 0,
    totalLeads: leadsRes.count ?? 0,
    whatsappLeads: waRes.count ?? 0,
    phoneLeads: phRes.count ?? 0,
    todayLeads: todayLeadsCount ?? 0,
    pendingApprovals: pendingCountRes ?? 0,
    topOffice,
  };
}
