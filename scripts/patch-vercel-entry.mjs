// Nitro's Vercel "node" entry redefines `req.socket.remoteAddress` on every
// request without `configurable: true`. The first defineProperty makes the
// property non-configurable, so the next request on a reused socket (always
// the case under Vercel Fluid compute keep-alive) throws
// "TypeError: Cannot redefine property: remoteAddress" and the function
// crashes with FUNCTION_INVOCATION_FAILED. Patch the generated entry until
// the fix lands upstream (nitro v3 beta).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const entryPath = fileURLToPath(
  new URL("../.vercel/output/functions/__server.func/index.mjs", import.meta.url),
);

if (!existsSync(entryPath)) {
  console.log("[patch-vercel-entry] no Vercel entry found — skipping (non-Vercel build)");
  process.exit(0);
}

const source = readFileSync(entryPath, "utf8");
const broken = 'Object.defineProperty(req.socket, "remoteAddress", { get() {';
const fixed = 'Object.defineProperty(req.socket, "remoteAddress", { configurable: true, get() {';

if (source.includes(fixed)) {
  console.log("[patch-vercel-entry] already patched");
  process.exit(0);
}

if (!source.includes(broken)) {
  console.warn(
    "[patch-vercel-entry] WARNING: expected defineProperty snippet not found — " +
      "nitro output changed; verify the remoteAddress bug is fixed upstream.",
  );
  process.exit(0);
}

writeFileSync(entryPath, source.replace(broken, fixed));
console.log("[patch-vercel-entry] patched remoteAddress defineProperty (configurable: true)");
