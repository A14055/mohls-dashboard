import type { SupabaseClient } from "@supabase/supabase-js";

export type BannerType = "external" | "office";

export interface BannerAdminRow {
  id: string;
  title_ar: string;
  subtitle_ar: string | null;
  image_url: string;
  link_url: string | null;
  office_id: string | null;
  banner_type: BannerType;
  click_count: number;
  sort_order: number;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type BannerInsertInput = Pick<BannerAdminRow, "title_ar" | "image_url" | "banner_type"> &
  Partial<
    Pick<BannerAdminRow, "subtitle_ar" | "link_url" | "office_id" | "sort_order" | "active">
  >;

export async function fetchBannersAdmin(sb: SupabaseClient): Promise<BannerAdminRow[]> {
  const { data, error } = await sb
    .from("banners")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(normalizeBannerRow);
}

function normalizeBannerRow(raw: Record<string, unknown>): BannerAdminRow {
  const typeRaw = String(raw.banner_type ?? "external").toLowerCase();
  const banner_type: BannerType = typeRaw === "office" ? "office" : "external";
  return {
    id: String(raw.id),
    title_ar: String(raw.title_ar ?? ""),
    subtitle_ar: (raw.subtitle_ar as string | null) ?? null,
    image_url: String(raw.image_url ?? ""),
    link_url: (raw.link_url as string | null) ?? null,
    office_id: (raw.office_id as string | null) ?? null,
    banner_type,
    click_count: Number(raw.click_count ?? 0),
    sort_order: Number(raw.sort_order ?? 0),
    active: Boolean(raw.active),
    created_at: String(raw.created_at ?? ""),
    updated_at: String(raw.updated_at ?? ""),
  };
}

export async function insertBannerAdmin(sb: SupabaseClient, row: BannerInsertInput): Promise<BannerAdminRow> {
  const banner_type = row.banner_type === "office" ? "office" : "external";
  const office_id = banner_type === "office" ? row.office_id?.trim() || null : null;
  const link_url = banner_type === "external" ? row.link_url?.trim() || null : null;

  const { data, error } = await sb
    .from("banners")
    .insert({
      title_ar: row.title_ar.trim(),
      subtitle_ar: row.subtitle_ar?.trim() || null,
      image_url: row.image_url.trim(),
      link_url,
      office_id,
      banner_type,
      sort_order: row.sort_order ?? 0,
      active: row.active ?? true,
    })
    .select()
    .single();
  if (error) throw error;
  return normalizeBannerRow(data as Record<string, unknown>);
}

export async function updateBannerAdmin(
  sb: SupabaseClient,
  id: string,
  patch: Partial<
    Pick<
      BannerAdminRow,
      | "title_ar"
      | "subtitle_ar"
      | "image_url"
      | "link_url"
      | "office_id"
      | "banner_type"
      | "sort_order"
      | "active"
    >
  >,
): Promise<void> {
  const body: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (patch.title_ar !== undefined) body.title_ar = patch.title_ar.trim();
  if (patch.subtitle_ar !== undefined) body.subtitle_ar = patch.subtitle_ar?.trim() || null;
  if (patch.image_url !== undefined) body.image_url = patch.image_url.trim();
  if (patch.banner_type !== undefined) {
    const t = patch.banner_type === "office" ? "office" : "external";
    body.banner_type = t;
    if (t === "office") {
      body.link_url = null;
      if (patch.office_id !== undefined) body.office_id = patch.office_id?.trim() || null;
    } else {
      body.office_id = null;
      if (patch.link_url !== undefined) body.link_url = patch.link_url?.trim() || null;
    }
  } else {
    if (patch.link_url !== undefined) body.link_url = patch.link_url?.trim() || null;
    if (patch.office_id !== undefined) body.office_id = patch.office_id?.trim() || null;
  }
  if (patch.sort_order !== undefined) body.sort_order = patch.sort_order;
  if (patch.active !== undefined) body.active = patch.active;
  const { error } = await sb.from("banners").update(body).eq("id", id);
  if (error) throw error;
}

export async function deleteBannerAdmin(sb: SupabaseClient, id: string): Promise<void> {
  const { error } = await sb.from("banners").delete().eq("id", id);
  if (error) throw error;
}
