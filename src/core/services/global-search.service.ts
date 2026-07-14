import type { SupabaseClient } from "@supabase/supabase-js";

export type GlobalSearchHit = {
  id: string;
  kind: "office" | "user" | "lead";
  title: string;
  subtitle: string;
  to: string;
};

export async function runGlobalSearch(
  sb: SupabaseClient,
  query: string,
  limitPerKind = 6,
): Promise<GlobalSearchHit[]> {
  const q = query.trim();
  if (q.length < 2) return [];

  const pattern = `%${q.replace(/[%_]/g, "")}%`;
  const hits: GlobalSearchHit[] = [];

  const [officesRes, usersNameRes, usersEmailRes, usersPhoneRes, leadsRes] = await Promise.all([
    sb
      .from("offices")
      .select("id, name, city_name_snapshot, moderation_status")
      .ilike("name", pattern)
      .order("updated_at", { ascending: false })
      .limit(limitPerKind),
    sb
      .from("profiles")
      .select("id, display_name, email, phone, role")
      .ilike("display_name", pattern)
      .order("created_at", { ascending: false })
      .limit(limitPerKind),
    sb
      .from("profiles")
      .select("id, display_name, email, phone, role")
      .ilike("email", pattern)
      .order("created_at", { ascending: false })
      .limit(limitPerKind),
    sb
      .from("profiles")
      .select("id, display_name, email, phone, role")
      .ilike("phone", pattern)
      .order("created_at", { ascending: false })
      .limit(limitPerKind),
    sb
      .from("leads")
      .select("id, office_name, city, contact_type")
      .ilike("office_name", pattern)
      .order("created_at", { ascending: false })
      .limit(limitPerKind),
  ]);

  if (officesRes.error) throw officesRes.error;
  if (usersNameRes.error) throw usersNameRes.error;
  if (usersEmailRes.error) throw usersEmailRes.error;
  if (usersPhoneRes.error) throw usersPhoneRes.error;
  if (leadsRes.error) throw leadsRes.error;

  const userRows = dedupeById([
    ...(usersNameRes.data ?? []),
    ...(usersEmailRes.data ?? []),
    ...(usersPhoneRes.data ?? []),
  ]).slice(0, limitPerKind);

  for (const raw of officesRes.data ?? []) {
    const row = raw as {
      id: string;
      name: string;
      city_name_snapshot?: string | null;
      moderation_status?: string;
    };
    hits.push({
      id: row.id,
      kind: "office",
      title: row.name,
      subtitle: `${row.city_name_snapshot ?? "—"} · ${row.moderation_status ?? "—"}`,
      to: `/offices/${row.id}`,
    });
  }

  for (const raw of userRows) {
    const row = raw as {
      id: string;
      display_name?: string | null;
      email?: string | null;
      phone?: string | null;
      role?: string;
    };
    hits.push({
      id: row.id,
      kind: "user",
      title: row.display_name?.trim() || row.email || row.phone || "مستخدم",
      subtitle: `${row.role ?? "—"} · ${row.phone ?? row.email ?? ""}`,
      to: "/users",
    });
  }

  for (const raw of leadsRes.data ?? []) {
    const row = raw as {
      id: string;
      office_name: string;
      city?: string | null;
      contact_type?: string;
    };
    hits.push({
      id: row.id,
      kind: "lead",
      title: row.office_name,
      subtitle: `${row.city ?? "—"} · ${row.contact_type ?? "—"}`,
      to: "/leads",
    });
  }

  return hits;
}

function dedupeById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    out.push(row);
  }
  return out;
}
