/**
 * Provision dashboard admin: resolve auth user via password grant → createUser → signup,
 * then upsert public.profiles + public.admins (service_role bypasses RLS).
 *
 * Env: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_JWT,
 *      VITE_SUPABASE_ANON_KEY (for grant/signup fallback)
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { createClient } from "@supabase/supabase-js";

import { loadMergedEnv } from "./load-merged-env.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const ENV = loadMergedEnv(ROOT);

const url = (ENV.VITE_SUPABASE_URL ?? ENV.SUPABASE_URL ?? "").replace(/\/$/, "");
const serviceRole =
  ENV.SUPABASE_SERVICE_ROLE_JWT ?? ENV.SERVICE_ROLE_KEY ?? ENV.SUPABASE_SERVICE_ROLE ?? "";
const anon = ENV.VITE_SUPABASE_ANON_KEY ?? "";

const EMAIL = (ENV.BOOTSTRAP_ADMIN_EMAIL ?? "admin@mohlalink.com").trim();
const PASSWORD = ENV.BOOTSTRAP_ADMIN_PASSWORD ?? "Mohla@Admin2026!Link";
const DISPLAY_NAME = (ENV.BOOTSTRAP_ADMIN_DISPLAY_NAME ?? "Mohla Admin").trim();

async function sleep(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

function decodeJwtSub(token) {
  const part = token.split(".")[1];
  if (!part) return null;
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  try {
    const j = JSON.parse(Buffer.from(b64 + pad, "base64").toString("utf8"));
    const sub = j?.sub;
    return typeof sub === "string" ? sub : null;
  } catch {
    return null;
  }
}

async function passwordGrantUserId() {
  if (!anon) return null;
  const res = await fetch(`${url}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    console.log("[bootstrap-admin] password grant non-JSON:", res.status, text.slice(0, 300));
    return null;
  }
  if (!res.ok) {
    console.log("[bootstrap-admin] password grant failed HTTP", res.status, text.slice(0, 400));
    return null;
  }
  return decodeJwtSub(body?.access_token ?? "");
}

async function anonSignupUserId() {
  if (!anon) return null;
  const res = await fetch(`${url}/auth/v1/signup`, {
    method: "POST",
    headers: {
      apikey: anon,
      Authorization: `Bearer ${anon}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  });
  const text = await res.text();
  console.log("[bootstrap-admin] signup HTTP", res.status, text.slice(0, 500));
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return null;
  }
  const uid = body?.user?.id ?? body?.id;
  return typeof uid === "string" ? uid : null;
}

function looksDuplicateUserError(err) {
  if (!err) return false;
  const m = `${err.code ?? ""} ${err.message ?? ""}`.toLowerCase();
  return (
    m.includes("already") ||
    m.includes("duplicate") ||
    m.includes("registered") ||
    m.includes("exists") ||
    m.includes("422")
  );
}

async function fetchProfileIdByEmail(admin, email) {
  const raw = email.trim();
  const lc = raw.toLowerCase();
  for (const em of [...new Set([raw, lc])]) {
    const { data, error } = await admin.from("profiles").select("id").eq("email", em).maybeSingle();
    if (error && error.code !== "PGRST116") throw error;
    if (data?.id) return data.id;
  }
  return null;
}

async function main() {
  if (!url || !serviceRole) {
    console.error("[bootstrap-admin] Requires VITE_SUPABASE_URL + SUPABASE_SERVICE_ROLE_JWT.");
    process.exit(1);
  }
  console.log("[bootstrap-admin] URL:", url);
  if (!anon) {
    console.warn("[bootstrap-admin] Missing VITE_SUPABASE_ANON_KEY — password/signup fallback disabled.");
  }
  console.log("[bootstrap-admin] Ensuring:", EMAIL);

  const admin = createClient(url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  let userId = anon ? await passwordGrantUserId() : null;

  let createUserErr = null;

  if (!userId) {
    console.log("[bootstrap-admin] Trying admin createUser…");
    const { data: created, error: cErr } = await admin.auth.admin.createUser({
      email: EMAIL,
      password: PASSWORD,
      email_confirm: true,
      user_metadata: { full_name: DISPLAY_NAME },
    });
    createUserErr = cErr;

    if (!cErr && created?.user?.id) {
      userId = created.user.id;
      console.log("[bootstrap-admin] Created auth user (admin API).");
    } else if (looksDuplicateUserError(cErr)) {
      console.log("[bootstrap-admin] createUser duplicate — resolving profile id.");
      await sleep(250);
      let pid = await fetchProfileIdByEmail(admin, EMAIL);
      for (let i = 0; i < 6 && !pid; i++) {
        await sleep(400);
        pid = await fetchProfileIdByEmail(admin, EMAIL);
      }
      if (!pid) throw new Error(`No profiles row for ${EMAIL} — cannot sync duplicate user.`);

      const { error: uErr } = await admin.auth.admin.updateUserById(pid, {
        password: PASSWORD,
        email_confirm: true,
      });
      if (uErr) throw uErr;
      userId = pid;
    }
  }

  if (!userId && anon) {
    console.log("[bootstrap-admin] Trying anon /signup fallback…");
    const sid = await anonSignupUserId();
    if (sid) {
      userId = sid;
      console.log("[bootstrap-admin] Signup succeeded.");
    }
  }

  if (!userId) {
    const m = `${createUserErr?.message ?? ""} ${createUserErr?.code ?? ""}`.trim();
    throw new Error(
      (m ? `${m} — ` : "") +
        "Password grant/signup failed; verify VITE_SUPABASE_ANON_KEY, enable Email signups in Auth settings, or repair hosted Auth DB.",
    );
  }

  console.log("[bootstrap-admin] Resolved user id:", userId);

  const { error: pu } = await admin.auth.admin.updateUserById(userId, {
    password: PASSWORD,
    email_confirm: true,
    user_metadata: { full_name: "Muhla Admin" },
  });
  if (pu) console.warn("[bootstrap-admin] admin.updateUser (best-effort):", pu.message ?? pu);

  await sleep(150);

  const { error: pErr } = await admin.from("profiles").upsert(
    { id: userId, email: EMAIL, display_name: DISPLAY_NAME },
    { onConflict: "id" },
  );
  if (pErr) throw pErr;

  const { error: aErr } = await admin.from("admins").upsert(
    {
      profile_id: userId,
      role: "super_admin",
      active: true,
      invited_at: new Date().toISOString(),
    },
    { onConflict: "profile_id" },
  );
  if (aErr) throw aErr;

  console.log("[bootstrap-admin] DONE — profiles + admins OK for", userId);
}

main().catch((e) => {
  const m = `${e?.message ?? e}`;
  console.error("[bootstrap-admin] FAILED:", m);
  if (/permission denied for table/i.test(m)) {
    console.error(
      "[bootstrap-admin] Hint: run supabase/migrations/009_public_api_grants.sql (or 011) in SQL Editor so service_role/authenticated get GRANT on public tables.",
    );
  }
  process.exit(1);
});
