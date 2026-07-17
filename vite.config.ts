// @lovable.dev/vite-tanstack-config already wires these — avoid duplicating plugins:
//   - tanstackStart, viteReact, tailwindcss, tsConfigPaths, cloudflare when enabled at build-time,
//     componentTagger (dev-only), VITE_* env injection, @ path alias, React/TanStack dedupe,
//     error logger plugins, and sandbox detection (port/host/strictPort).
// You can extend via defineConfig({ vite: { ... } }) (below we add Nitro and disable Cloudflare).
import { nitro } from "nitro/vite";

import { defineConfig } from "@lovable.dev/vite-tanstack-config";

// Deploy targets:
// - Vercel: disable Cloudflare build output and use Nitro so SSR/server functions resolve.
//   See https://vercel.com/docs/frameworks/full-stack/tanstack-start
// - Cloudflare Workers: set cloudflare back to default (omit `false`) and remove nitro.
export default defineConfig({
  cloudflare: false,
  tanstackStart: {
    server: { entry: "server" },
  },
  vite: {
    plugins: [
      nitro({
        // Vercel sets `VERCEL` during build — required for the correct serverless output layout.
        preset: process.env.VERCEL ? "vercel" : "node-server",
        // Vercel's Node.js launcher expects a `(req, res)` handler; the default
        // "web" entry format ({ fetch }) crashes every invocation with
        // FUNCTION_INVOCATION_FAILED. Force the node-compatible entry.
        vercel: { entryFormat: "node" },
      }),
    ],
  },
});
