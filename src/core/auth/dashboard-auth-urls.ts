/** إنتاج لوحة الإدارة — fallback إن لم يُضبط env على Vercel. */
const kProductionDashboardOrigin = "https://www.mohlalink.com";

/** يزيل الشرطة المائلة الأخيرة من عنوان الأساس. */
function trimBase(url: string): string {
  return url.trim().replace(/\/$/, "");
}

function isAbsoluteHttpUrl(value: string): boolean {
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:";
  } catch {
    return false;
  }
}

function envDashboardSiteUrl(): string {
  const keys = ["VITE_DASHBOARD_SITE_URL", "DASHBOARD_SITE_URL"] as const;
  const im =
    typeof import.meta !== "undefined"
      ? (import.meta.env as Record<string, string | undefined>)
      : {};
  for (const key of keys) {
    const v = im[key];
    if (v && v.trim().length > 0) return trimBase(v);
  }
  if (typeof process !== "undefined" && process.env) {
    for (const key of keys) {
      const v = process.env[key];
      if (v && v.trim().length > 0) return trimBase(v);
    }
  }
  return "";
}

/**
 * رابط إعادة التعيين الذي يُرسل لـ GoTrue في [redirect_to].
 * يجب أن يطابق أحد عناوين Redirect URLs في Supabase (وليس deep link التطبيق).
 */
export function dashboardPasswordResetRedirectUrl(requestOrigin?: string): string {
  const fromEnv = envDashboardSiteUrl();
  const fromOrigin =
    requestOrigin && isAbsoluteHttpUrl(requestOrigin) ? trimBase(requestOrigin) : "";
  const base = fromEnv || fromOrigin || kProductionDashboardOrigin;
  return `${base}/reset-password`;
}

/** يتأكد أن الرابط مطلقاً ومسموحاً في Supabase Redirect URLs. */
export function assertDashboardPasswordResetRedirect(redirectTo: string): string {
  if (!isAbsoluteHttpUrl(redirectTo)) {
    throw new Error(
      `رابط إعادة التعيين غير صالح: ${redirectTo}. أضف VITE_DASHBOARD_SITE_URL على السيرفر.`,
    );
  }
  return redirectTo;
}

/** للعميل — يفضّل VITE_DASHBOARD_SITE_URL ثم origin الحالي. */
export function dashboardPasswordResetRedirectUrlClient(): string {
  return dashboardPasswordResetRedirectUrl(
    typeof window !== "undefined" ? window.location.origin : undefined,
  );
}
