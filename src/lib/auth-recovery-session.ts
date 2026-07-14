import type { SupabaseClient } from "@supabase/supabase-js";

import { setPasswordRecoveryPending } from "@/lib/password-recovery-session";

/**
 * يستخرج جلسة استعادة كلمة المرور من ?code= أو #access_token= أو token_hash=.
 */
export async function establishRecoverySessionFromUrl(
  sb: SupabaseClient,
  href: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const url = new URL(href);

  if (url.searchParams.has("code")) {
    const { data: existing } = await sb.auth.getSession();
    if (!existing.session) {
      const { error } = await sb.auth.exchangeCodeForSession(href);
      if (error) return { ok: false, message: error.message };
    }
    setPasswordRecoveryPending();
    window.history.replaceState({}, document.title, url.pathname);
    return { ok: true };
  }

  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type");
  if (tokenHash && type === "recovery") {
    const { error } = await sb.auth.verifyOtp({ token_hash: tokenHash, type: "recovery" });
    if (error) return { ok: false, message: error.message };
    setPasswordRecoveryPending();
    window.history.replaceState({}, document.title, url.pathname);
    return { ok: true };
  }

  const hash = url.hash.replace(/^#/, "");
  if (hash.length > 0) {
    const params = new URLSearchParams(hash);
    const accessToken = params.get("access_token");
    const refreshToken = params.get("refresh_token");
    if (accessToken && refreshToken) {
      const { error } = await sb.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (error) return { ok: false, message: error.message };
      setPasswordRecoveryPending();
      window.history.replaceState({}, document.title, url.pathname);
      return { ok: true };
    }
    if (params.get("type") === "recovery" || params.get("type") === "signup") {
      setPasswordRecoveryPending();
    }
  }

  const { data, error } = await sb.auth.getSession();
  if (error) return { ok: false, message: error.message };
  if (data.session) {
    setPasswordRecoveryPending();
    return { ok: true };
  }

  return {
    ok: false,
    message:
      "انتهت صلاحية الرابط أو أنه غير صالح. اطلب بريد استعادة جديداً من صفحة تسجيل دخول اللوحة.",
  };
}
