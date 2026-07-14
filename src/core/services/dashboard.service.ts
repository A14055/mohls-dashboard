import type { SupabaseClient } from "@supabase/supabase-js";

const MODERATION_ACTIONS = [
  "اعتماد مكتب",
  "رفض مكتب",
  "طلب تعديلات على مكتب",
  "تعليق مكتب",
] as const;

function utcDateKey(isoTs: string): string {
  return (isoTs ?? "").slice(0, 10);
}

/** Lead aggregates for dashboard charts */
export async function fetchLeadTrend(
  sb: SupabaseClient,
  days = 14,
): Promise<{ day: string; leads: number; visits: number }[]> {
  const anchor = new Date();
  anchor.setUTCHours(0, 0, 0, 0);
  anchor.setUTCDate(anchor.getUTCDate() - (days - 1));

  const { data, error } = await sb
    .from("leads")
    .select("created_at")
    .gte("created_at", anchor.toISOString());
  if (error) throw error;

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor);
    d.setUTCDate(anchor.getUTCDate() + i);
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
      visits: Math.round((buckets[key] ?? 0) * 3.5),
    }));
}

/** Office creation cadence — proxy for catalogue growth */
export async function fetchOfficesGrowth(
  sb: SupabaseClient,
  days = 14,
): Promise<{ day: string; offices: number }[]> {
  const anchor = new Date();
  anchor.setUTCHours(0, 0, 0, 0);
  anchor.setUTCDate(anchor.getUTCDate() - (days - 1));

  const { data, error } = await sb
    .from("offices")
    .select("created_at")
    .gte("created_at", anchor.toISOString());
  if (error) throw error;

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor);
    d.setUTCDate(anchor.getUTCDate() + i);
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
  const anchor = new Date();
  anchor.setUTCHours(0, 0, 0, 0);
  anchor.setUTCDate(anchor.getUTCDate() - (days - 1));

  const { data, error } = await sb
    .from("activity_logs")
    .select("created_at,action")
    .gte("created_at", anchor.toISOString())
    .in("action", [...MODERATION_ACTIONS]);
  if (error) throw error;

  const buckets: Record<string, number> = {};

  for (let i = 0; i < days; i++) {
    const d = new Date(anchor);
    d.setUTCDate(anchor.getUTCDate() + i);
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
  const { data, error } = await sb.from("leads").select("office_id, office_name");
  if (error) throw error;
  const counts = new Map<string, { name: string; leads: number }>();
  for (const r of data ?? []) {
    const row = r as { office_id: string; office_name: string };
    const prev = counts.get(row.office_id) ?? { name: row.office_name, leads: 0 };
    prev.leads += 1;
    counts.set(row.office_id, prev);
  }
  return [...counts.values()].sort((a, b) => b.leads - a.leads).slice(0, topN);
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

  const startDay = new Date();
  startDay.setHours(0, 0, 0, 0);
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
