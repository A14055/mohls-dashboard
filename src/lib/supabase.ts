import { createClient, type SupabaseClient } from "@supabase/supabase-js";

let sharedClient: SupabaseClient | undefined;

function firstDefinedEnv(...keys: readonly string[]): string | undefined {
  const im = import.meta.env as Record<string, string | undefined>;
  for (const key of keys) {
    const a = im[key];
    if (typeof a === "string" && a.trim().length > 0) {
      return a.trim();
    }
  }
  const pe =
    typeof process !== "undefined" && typeof process.env !== "undefined"
      ? process.env
      : undefined;
  if (pe !== undefined) {
    for (const key of keys) {
      const b = pe[key];
      if (typeof b === "string" && b.trim().length > 0) {
        return b.trim();
      }
    }
  }
  return undefined;
}

/**
 * Singleton anon Supabase client (browser + SSR).
 * Never use service_role in this codebase.
 */
export function getSupabase(): SupabaseClient {
  const url = firstDefinedEnv("VITE_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL");
  const anonKey = firstDefinedEnv("VITE_SUPABASE_ANON_KEY", "NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!url || !anonKey) {
    throw new Error(
      "Missing Supabase env: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env.local " +
        "(or NEXT_PUBLIC_* equivalents if your bundler exposes them). " +
        "Use the anon JWT from Supabase → Settings → API.",
    );
  }
  if (!sharedClient) {
    const isBrowser = typeof window !== "undefined";
    sharedClient = createClient(url, anonKey, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
        detectSessionInUrl: isBrowser,
        flowType: "pkce",
      },
    });
  }
  return sharedClient;
}
