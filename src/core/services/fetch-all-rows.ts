/**
 * Supabase (PostgREST) returns at most 1000 rows per request. Any statistic that
 * reads raw rows must page through them, otherwise it silently stops at 1000.
 * `build(from, to)` must return a query with a stable `.order(...)` and `.range(from, to)`.
 */
export const SUPABASE_PAGE_SIZE = 1000;

export async function fetchAllRows<T>(
  build: (from: number, to: number) => PromiseLike<{ data: unknown[] | null; error: unknown }>,
): Promise<T[]> {
  const out: T[] = [];
  const fetchPage = async (index: number): Promise<T[]> => {
    const from = index * SUPABASE_PAGE_SIZE;
    const { data, error } = await build(from, from + SUPABASE_PAGE_SIZE - 1);
    if (error) throw error;
    return (data ?? []) as T[];
  };
  // First page alone: most tables fit in it, so small reads stay one request.
  const first = await fetchPage(0);
  out.push(...first);
  if (first.length < SUPABASE_PAGE_SIZE) return out;
  // Then pages in parallel batches, in order, until a short page is reached.
  for (let next = 1; ; next += PARALLEL_PAGES) {
    const batch = await Promise.all(
      Array.from({ length: PARALLEL_PAGES }, (_, i) => fetchPage(next + i)),
    );
    for (const page of batch) {
      out.push(...page);
      if (page.length < SUPABASE_PAGE_SIZE) return out;
    }
  }
}

/** Pages fetched at the same time after the first one. */
const PARALLEL_PAGES = 4;

/** Saudi Arabia is UTC+3 all year (no DST). */
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000;

/** Calendar day (YYYY-MM-DD) of a timestamp in Riyadh time. */
export function riyadhDateKey(isoTs: string): string {
  const t = Date.parse(isoTs ?? "");
  if (Number.isNaN(t)) return "";
  return new Date(t + RIYADH_OFFSET_MS).toISOString().slice(0, 10);
}

/** Start of the Riyadh calendar day `daysAgo` days before today, as a real instant. */
export function riyadhStartOfDay(daysAgo = 0, now = new Date()): Date {
  const local = new Date(now.getTime() + RIYADH_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  local.setUTCDate(local.getUTCDate() - daysAgo);
  return new Date(local.getTime() - RIYADH_OFFSET_MS);
}

/** Start of the current Riyadh calendar month, as a real instant. */
export function riyadhStartOfMonth(now = new Date()): Date {
  const local = new Date(now.getTime() + RIYADH_OFFSET_MS);
  local.setUTCHours(0, 0, 0, 0);
  local.setUTCDate(1);
  return new Date(local.getTime() - RIYADH_OFFSET_MS);
}
