import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetch-all-rows";

import { buildLeadUserDisplay, normalizeDisplayField } from "@/core/lead-user-display";
import type { Lead } from "@/core/types";

type LeadRow = {
  id: string;
  user_id?: string | null;
  office_id?: string;
  office_name?: string;
  city?: string | null;
  contact_type?: string;
  source?: string;
  created_at?: string;
};

type ProfileRow = {
  id: string;
  display_name?: string | null;
  phone?: string | null;
  email?: string | null;
};

export async function fetchLeadsMapped(sb: SupabaseClient): Promise<Lead[]> {
  const rows = await fetchAllRows<LeadRow>((from, to) =>
    sb
      .from("leads")
      .select("id, user_id, office_id, office_name, city, contact_type, source, created_at")
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .range(from, to),
  );
  const userIds = [
    ...new Set(
      rows.map((r) => normalizeDisplayField(r.user_id)).filter((id): id is string => Boolean(id)),
    ),
  ];

  const profileById = new Map<string, ProfileRow>();
  const chunkSize = 200;
  for (let i = 0; i < userIds.length; i += chunkSize) {
    const chunk = userIds.slice(i, i + chunkSize);
    const { data: profs, error: pErr } = await sb
      .from("profiles")
      .select("id, display_name, phone, email")
      .in("id", chunk);
    if (pErr) throw pErr;
    for (const p of (profs ?? []) as ProfileRow[]) {
      profileById.set(p.id, p);
    }
  }

  return rows.map((raw): Lead => {
    const normalizedSource = (raw.source ?? "app").toLowerCase();
    const source: Lead["source"] =
      normalizedSource === "web" || normalizedSource === "referral" ? normalizedSource : "app";

    const rawCt = (raw.contact_type ?? "").toLowerCase();
    const contactTypeRaw: Lead["contactTypeRaw"] =
      rawCt === "whatsapp" || rawCt === "phone" ? rawCt : null;

    const uid = normalizeDisplayField(raw.user_id);
    const profile = uid ? profileById.get(uid) : undefined;
    const display = buildLeadUserDisplay(raw.user_id, profile);

    const legacyPrimary = display.isGuest ? "زائر" : display.primary;
    const legacySecondary = display.secondary ?? "—";

    return {
      id: raw.id,
      userId: uid,
      userDisplay: {
        primary: display.primary,
        secondary: display.secondary,
        initials: display.initials,
        isGuest: display.isGuest,
      },
      userSearchText: display.searchText.toLowerCase(),
      userName: legacyPrimary,
      userPhone: legacySecondary,
      officeId: raw.office_id ?? "",
      officeName: raw.office_name ?? "",
      city: raw.city ?? "—",
      serviceType:
        contactTypeRaw === "whatsapp" ? "واتساب" : contactTypeRaw === "phone" ? "اتصال" : "—",
      contactTypeRaw,
      source,
      createdAt: raw.created_at ?? new Date().toISOString(),
    };
  });
}
