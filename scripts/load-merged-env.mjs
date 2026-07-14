/** Merge `.env.local` with `process.env` (process overrides). Root = admin-hub root. */
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

function parseEnv(contents) {
  const out = {};
  for (const line of contents.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith("#")) continue;
    const i = t.indexOf("=");
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    out[k] = v;
  }
  return out;
}

/**
 * @param {string} projectRoot Absolute path to `admin-hub/`
 */
export function loadMergedEnv(projectRoot) {
  const merged = {};
  const path = resolve(projectRoot, ".env.local");
  if (existsSync(path)) Object.assign(merged, parseEnv(readFileSync(path, "utf8")));
  Object.assign(merged, process.env);
  return merged;
}
