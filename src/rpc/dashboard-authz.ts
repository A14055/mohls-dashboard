import type { SupabaseClient } from "@supabase/supabase-js";

/** Decode JWT payload (Supabase verifies signature on API routes; we gate by admins row via service client). */

export function decodeJwtPayload(token: string): Record<string, unknown> | null {
  const part = token.split(".")[1];
  if (!part) return null;
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  try {
    const json = Buffer.from(b64 + pad, "base64").toString("utf8");
    return JSON.parse(json) as Record<string, unknown>;
  } catch {
    return null;
  }
}

export function assertFreshAccessToken(accessToken: string): string {
  const payload = decodeJwtPayload(accessToken);
  const sub = typeof payload?.sub === "string" ? payload.sub : null;
  const expSec = typeof payload?.exp === "number" ? payload.exp : null;
  if (!sub || expSec === null) {
    throw new Error("Invalid session token.");
  }
  if (expSec * 1000 < Date.now() - 30_000) {
    throw new Error("Session expired — sign in again.");
  }
  return sub;
}

export type StaffElevatedRole = "super_admin" | "moderator";

/** Any dashboard role (including viewer) — for read-only server routes. */
export async function assertAnyActiveAdmin(
  serviceSb: SupabaseClient,
  accessToken: string,
): Promise<{ profileId: string; role: string }> {
  const profileId = assertFreshAccessToken(accessToken);
  const { data: row, error } = await serviceSb
    .from("admins")
    .select("role, active")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw error;
  const typed = row as { role?: string; active?: boolean } | null;
  const r = typed?.role;
  const active = typed?.active === true;
  if (!active || r == null || r === "") {
    throw new Error("Forbidden — ليس لديك صلاحية لوحة التحكم.");
  }
  return { profileId, role: r };
}

export async function assertElevatedStaff(
  serviceSb: SupabaseClient,
  accessToken: string,
): Promise<{ profileId: string; role: StaffElevatedRole }> {
  const profileId = assertFreshAccessToken(accessToken);
  const { data: row, error } = await serviceSb
    .from("admins")
    .select("role, active")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw error;
  const typed = row as { role?: string; active?: boolean } | null;
  const r = typed?.role;
  const active = typed?.active === true;
  if (!active || (r !== "super_admin" && r !== "moderator")) {
    throw new Error("Forbidden — elevated staff role required.");
  }
  return { profileId, role: r as StaffElevatedRole };
}

export async function assertSuperAdmin(
  serviceSb: SupabaseClient,
  accessToken: string,
): Promise<{ profileId: string }> {
  const profileId = assertFreshAccessToken(accessToken);
  const { data: row, error } = await serviceSb
    .from("admins")
    .select("role, active")
    .eq("profile_id", profileId)
    .maybeSingle();
  if (error) throw error;
  const typed = row as { role?: string; active?: boolean } | null;
  if (typed?.active !== true || typed.role !== "super_admin") {
    throw new Error("Forbidden — مدير عام فقط.");
  }
  return { profileId };
}
