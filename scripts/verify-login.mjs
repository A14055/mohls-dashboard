/**
 * Validates password grant + RLS-visible admins row for the dashboard login path.
 *
 * Loads admin-hub/.env.local merged with process.env (see scripts/load-merged-env.mjs).
 * Run after: npm run bootstrap:admin
 */
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { loadMergedEnv } from "./load-merged-env.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const ENV = loadMergedEnv(ROOT);

const url = (ENV.VITE_SUPABASE_URL ?? ENV.SUPABASE_URL ?? "").replace(/\/$/, "");
const anon = ENV.VITE_SUPABASE_ANON_KEY;
const email = ENV.VERIFY_ADMIN_EMAIL ?? "admin@muhla.local";
const password = ENV.VERIFY_ADMIN_PASSWORD ?? "MuhlaDash#2026!";

if (!url || !anon) {
  console.error("Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY (.env.local or env).");
  process.exit(1);
}

function decodeJwtPayload(token) {
  const part = token.split(".")[1];
  if (!part) return {};
  const b64 = part.replace(/-/g, "+").replace(/_/g, "/");
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  return JSON.parse(Buffer.from(b64 + pad, "base64").toString("utf8"));
}

const tokenUrl = `${url}/auth/v1/token?grant_type=password`;
const res = await fetch(tokenUrl, {
  method: "POST",
  headers: {
    apikey: anon,
    Authorization: `Bearer ${anon}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ email, password }),
});

const text = await res.text();
let body;
try {
  body = JSON.parse(text);
} catch {
  body = text;
}

if (!res.ok) {
  console.error("HTTP", res.status, body);
  if (res.status >= 500 || String(body?.msg ?? "").includes("Database error")) {
    console.error(
      "\nHint (Supabase Auth / auth.users): if users were inserted via raw SQL, NULL token columns break password grant. Try once in SQL Editor:\n" +
        "  admin-hub/supabase/manual/fix_auth_token_nulls.sql\n" +
        "Or use a fresh Supabase project + migrations + bootstrap:admin.",
    );
  }
  process.exit(1);
}

const access = body?.access_token;
if (!access) {
  console.error("No access_token", body);
  process.exit(1);
}

const uid = decodeJwtPayload(access).sub;
if (!uid) {
  console.error("No sub in JWT");
  process.exit(1);
}

const restHeaders = {
  apikey: anon,
  Authorization: `Bearer ${access}`,
};

const adminsUrl = `${url}/rest/v1/admins?profile_id=eq.${encodeURIComponent(uid)}&select=role,active`;
const adminsRes = await fetch(adminsUrl, {
  headers: { ...restHeaders, Accept: "application/json", Prefer: "return=representation" },
});

if (!adminsRes.ok) {
  console.error("admins REST", adminsRes.status, await adminsRes.text());
  process.exit(2);
}

const adminsRows = await adminsRes.json();
const row = Array.isArray(adminsRows) ? adminsRows[0] : null;
if (!row?.role || row.active !== true) {
  console.error(
    "admins membership missing or inactive — run: npm run bootstrap:admin\n",
    "got:",
    adminsRows,
  );
  process.exit(2);
}

console.log("OK — password grant:", email, "| user:", uid);
console.log("OK — admins:", row.role, "active=", row.active);
process.exit(0);
