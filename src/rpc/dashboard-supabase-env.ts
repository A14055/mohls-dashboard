import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client — only inside server handlers (Node on Vercel).
 * Prefer non-`VITE_*` names on Vercel: `VITE_` is for Vite client injection; some hosts
 * still expose them to the server, but `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_JWT` is reliable.
 */
export function getDashboardServiceSupabase(): SupabaseClient {
  const url = (
    process.env.SUPABASE_URL ??
    process.env.VITE_SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  )
    .trim()
    .replace(/\/$/, "");
  const serviceJwt = (
    process.env.SUPABASE_SERVICE_ROLE_JWT ??
    process.env.SUPABASE_SERVICE_ROLE_KEY ??
    process.env.SERVICE_ROLE_KEY ??
    ""
  ).trim();
  if (!url || !serviceJwt) {
    const missing = [!url && "SUPABASE_URL or VITE_SUPABASE_URL", !serviceJwt && "SUPABASE_SERVICE_ROLE_JWT"]
      .filter(Boolean)
      .join(" + ");
    throw new Error(
      `Missing ${missing} on the server. ` +
        "Local: copy admin-hub/.env.example → .env.local. " +
        "Vercel: Settings → Environment Variables — set at least " +
        "`SUPABASE_URL` (project URL) and `SUPABASE_SERVICE_ROLE_JWT` (service_role key from Supabase → API). " +
        "Enable for Production and Preview, then Redeploy. (.env.local is never uploaded.)",
    );
  }
  return createClient(url, serviceJwt, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
