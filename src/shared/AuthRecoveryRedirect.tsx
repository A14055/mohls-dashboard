import { useEffect } from "react";

import { setPasswordRecoveryPending } from "@/lib/password-recovery-session";

function urlHasRecoveryAuthParams(url: URL): boolean {
  if (url.searchParams.has("code")) return true;
  if (url.searchParams.get("type") === "recovery") return true;
  if (url.searchParams.has("token_hash")) return true;
  const hash = url.hash.replace(/^#/, "");
  if (!hash) return false;
  return hash.includes("access_token") || hash.includes("type=recovery") || hash.includes("type%3Drecovery");
}

/**
 * بعد verify من Supabase يُعاد التوجيه غالباً إلى `/` مع ?code= — ننقل فوراً إلى `/reset-password`.
 */
export function AuthRecoveryRedirect() {
  useEffect(() => {
    if (typeof window === "undefined") return;

    const url = new URL(window.location.href);
    if (url.pathname === "/reset-password") return;
    if (!urlHasRecoveryAuthParams(url)) return;

    setPasswordRecoveryPending();
    const target = `/reset-password${url.search}${url.hash}`;
    window.location.replace(target);
  }, []);

  return null;
}
