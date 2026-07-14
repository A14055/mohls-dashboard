import type { SupabaseClient } from "@supabase/supabase-js";

export interface CatalogUsageMaps {
  categoryById: Record<string, number>;
  cityById: Record<string, number>;
  financingById: Record<string, number>;
}

/** One round-trip per junction + offices; used to guard catalog deletes in the admin UI. */
export async function fetchCatalogUsageMaps(sb: SupabaseClient): Promise<CatalogUsageMaps> {
  const [oc, of, off] = await Promise.all([
    sb.from("office_categories").select("category_id"),
    sb.from("office_financing_types").select("financing_type_id"),
    sb.from("offices").select("city_id"),
  ]);
  if (oc.error) throw oc.error;
  if (of.error) throw of.error;
  if (off.error) throw off.error;

  const catRows = (oc.data ?? []) as { category_id: string }[];
  const finRows = (of.data ?? []) as { financing_type_id: string }[];
  const cityRows = (off.data ?? []) as { city_id: string | null }[];

  const categoryById: Record<string, number> = {};
  for (const r of catRows) {
    categoryById[r.category_id] = (categoryById[r.category_id] ?? 0) + 1;
  }
  const financingById: Record<string, number> = {};
  for (const r of finRows) {
    financingById[r.financing_type_id] = (financingById[r.financing_type_id] ?? 0) + 1;
  }
  const cityById: Record<string, number> = {};
  for (const r of cityRows) {
    if (!r.city_id) continue;
    cityById[r.city_id] = (cityById[r.city_id] ?? 0) + 1;
  }
  return { categoryById, cityById, financingById };
}
