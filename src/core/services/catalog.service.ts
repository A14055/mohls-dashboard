import type { SupabaseClient } from "@supabase/supabase-js";

export interface CategoryAdminRow {
  id: string;
  name_ar: string;
  name_en: string | null;
  slug: string | null;
  sort_order: number;
  created_at: string;
}

export interface CityAdminRow {
  id: string;
  name_ar: string;
  name_en: string | null;
  region: string | null;
  sort_order: number;
  created_at: string;
}

export interface FinancingTypeAdminRow {
  id: string;
  name_ar: string;
  name_en: string | null;
  slug: string | null;
  sort_order: number;
  created_at: string;
}

export async function fetchCategoriesAdmin(sb: SupabaseClient): Promise<CategoryAdminRow[]> {
  const { data, error } = await sb
    .from("categories")
    .select("id, name_ar, name_en, slug, sort_order, created_at")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CategoryAdminRow[];
}

export async function fetchCitiesAdmin(sb: SupabaseClient): Promise<CityAdminRow[]> {
  const { data, error } = await sb
    .from("cities")
    .select("id, name_ar, name_en, region, sort_order, created_at")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as CityAdminRow[];
}

export async function fetchFinancingTypesAdmin(sb: SupabaseClient): Promise<FinancingTypeAdminRow[]> {
  const { data, error } = await sb
    .from("financing_types")
    .select("id, name_ar, name_en, slug, sort_order, created_at")
    .order("sort_order", { ascending: true });
  if (error) throw error;
  return (data ?? []) as FinancingTypeAdminRow[];
}

export async function upsertCategory(
  sb: SupabaseClient,
  row: Partial<CategoryAdminRow> & { name_ar: string },
): Promise<void> {
  const payload = {
    name_ar: row.name_ar.trim(),
    name_en: row.name_en?.trim() || null,
    slug: row.slug?.trim() ? row.slug.trim() : null,
    sort_order: row.sort_order ?? 0,
  };
  if (row.id) {
    const { error } = await sb.from("categories").update(payload).eq("id", row.id);
    if (error) throw error;
    return;
  }
  const { error } = await sb.from("categories").insert(payload);
  if (error) throw error;
}

export async function upsertCity(
  sb: SupabaseClient,
  row: Partial<CityAdminRow> & { name_ar: string },
): Promise<void> {
  const payload = {
    name_ar: row.name_ar.trim(),
    name_en: row.name_en?.trim() || null,
    region: row.region?.trim() || null,
    sort_order: row.sort_order ?? 0,
  };
  if (row.id) {
    const { error } = await sb.from("cities").update(payload).eq("id", row.id);
    if (error) throw error;
    return;
  }
  const { error } = await sb.from("cities").insert(payload);
  if (error) throw error;
}

export async function upsertFinancingType(
  sb: SupabaseClient,
  row: Partial<FinancingTypeAdminRow> & { name_ar: string },
): Promise<void> {
  const payload = {
    name_ar: row.name_ar.trim(),
    name_en: row.name_en?.trim() || null,
    slug: row.slug?.trim() ? row.slug.trim() : null,
    sort_order: row.sort_order ?? 0,
  };
  if (row.id) {
    const { error } = await sb.from("financing_types").update(payload).eq("id", row.id);
    if (error) throw error;
    return;
  }
  const { error } = await sb.from("financing_types").insert(payload);
  if (error) throw error;
}

export async function countCategoryOfficeLinks(sb: SupabaseClient, categoryId: string): Promise<number> {
  const { count, error } = await sb
    .from("office_categories")
    .select("office_id", { count: "exact", head: true })
    .eq("category_id", categoryId);
  if (error) throw error;
  return count ?? 0;
}

export async function countFinancingOfficeLinks(
  sb: SupabaseClient,
  financingTypeId: string,
): Promise<number> {
  const { count, error } = await sb
    .from("office_financing_types")
    .select("office_id", { count: "exact", head: true })
    .eq("financing_type_id", financingTypeId);
  if (error) throw error;
  return count ?? 0;
}

export async function countOfficesUsingCity(sb: SupabaseClient, cityId: string): Promise<number> {
  const { count, error } = await sb
    .from("offices")
    .select("id", { count: "exact", head: true })
    .eq("city_id", cityId);
  if (error) throw error;
  return count ?? 0;
}

export async function deleteCategoryIfUnused(sb: SupabaseClient, id: string): Promise<void> {
  const n = await countCategoryOfficeLinks(sb, id);
  if (n > 0) {
    throw new Error(`لا يمكن الحذف: ${n} مكتب مرتبط بهذا التصنيف.`);
  }
  const { error } = await sb.from("categories").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteFinancingTypeIfUnused(sb: SupabaseClient, id: string): Promise<void> {
  const n = await countFinancingOfficeLinks(sb, id);
  if (n > 0) {
    throw new Error(`لا يمكن الحذف: ${n} مكتب مرتبط بنوع الخدمة.`);
  }
  const { error } = await sb.from("financing_types").delete().eq("id", id);
  if (error) throw error;
}

export async function deleteCityIfUnused(sb: SupabaseClient, id: string): Promise<void> {
  const n = await countOfficesUsingCity(sb, id);
  if (n > 0) {
    throw new Error(`لا يمكن الحذف: ${n} مكتب يستخدم هذه المدينة (city_id).`);
  }
  const { error } = await sb.from("cities").delete().eq("id", id);
  if (error) throw error;
}
