/** يُضبط في [beforeLoad] لصفحة الاستعادة عند وجود [code] في الرابط (قبل تبادل الرمز). */
const PASSWORD_RECOVERY_SESSION_KEY = "mahla_password_recovery";

export function setPasswordRecoveryPending(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.setItem(PASSWORD_RECOVERY_SESSION_KEY, "1");
}

export function clearPasswordRecoveryPending(): void {
  if (typeof window === "undefined") return;
  window.sessionStorage.removeItem(PASSWORD_RECOVERY_SESSION_KEY);
}

export function isPasswordRecoveryPending(): boolean {
  return (
    typeof window !== "undefined" &&
    window.sessionStorage.getItem(PASSWORD_RECOVERY_SESSION_KEY) === "1"
  );
}

/** يقرأ [amr] من JWT جلسة GoTrue؛ جلسات «استعادة كلمة المرور» تتضمّن method: recovery. */
export function accessTokenHasRecoveryMethod(accessToken: string | undefined): boolean {
  if (!accessToken) return false;
  const part = accessToken.split(".")[1];
  if (!part) return false;
  try {
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const json = JSON.parse(atob(base64)) as Record<string, unknown>;
    const amr = json.amr;
    if (!Array.isArray(amr)) return false;
    return amr.some((item) => {
      if (typeof item === "string") return item === "recovery";
      if (item && typeof item === "object" && "method" in item) {
        return (item as { method?: string }).method === "recovery";
      }
      return false;
    });
  } catch {
    return false;
  }
}
