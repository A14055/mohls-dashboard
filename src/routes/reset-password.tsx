import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { z } from "zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { toast } from "sonner";

import { useAdminAuth } from "@/core/context/AdminAuthContext";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { establishRecoverySessionFromUrl } from "@/lib/auth-recovery-session";
import {
  clearPasswordRecoveryPending,
  setPasswordRecoveryPending,
} from "@/lib/password-recovery-session";
import { getSupabase } from "@/lib/supabase";

const searchSchema = z.object({
  code: z.string().optional(),
});

export const Route = createFileRoute("/reset-password")({
  beforeLoad: () => {
    if (typeof window === "undefined") return;
    const u = new URL(window.location.href);
    if (u.searchParams.has("code")) setPasswordRecoveryPending();
    else if (u.hash.includes("type=recovery") || u.hash.includes("type%3Drecovery")) {
      setPasswordRecoveryPending();
    }
  },
  validateSearch: (raw: Record<string, unknown>) => searchSchema.parse(raw ?? {}),
  component: ResetPasswordPage,
});

const passwordSchema = z
  .object({
    password: z.string().min(6, "كلمة المرور يجب أن تكون 6 أحرف على الأقل"),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "كلمتا المرور غير متطابقتين",
    path: ["confirm"],
  });

function mobileAppDownloadHref(): string | undefined {
  const im = import.meta.env as Record<string, string | undefined>;
  const raw = im.VITE_MAHLA_APP_DOWNLOAD_URL?.trim();
  return raw && raw.length > 0 ? raw : undefined;
}

function ResetPasswordPage() {
  const nav = useNavigate();
  const { signOut } = useAdminAuth();
  const [booting, setBooting] = useState(true);
  const [bootError, setBootError] = useState<string | null>(null);
  const [sessionReady, setSessionReady] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [busy, setBusy] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const passwordSavedRef = useRef(false);

  const goToLogin = useCallback(async () => {
    setLeaving(true);
    try {
      clearPasswordRecoveryPending();
      await signOut();
      void nav({ to: "/login", replace: true });
    } finally {
      setLeaving(false);
    }
  }, [nav, signOut]);

  const establishSession = useCallback(async () => {
    if (passwordSavedRef.current) {
      setBooting(false);
      return;
    }
    if (typeof window === "undefined") {
      setBooting(false);
      return;
    }
    const sb = getSupabase();
    const href = window.location.href;
    try {
      const established = await establishRecoverySessionFromUrl(sb, href);
      if (!established.ok) {
        if (passwordSavedRef.current) return;
        clearPasswordRecoveryPending();
        setBootError(established.message);
        return;
      }
      if (!passwordSavedRef.current) setSessionReady(true);
    } catch (e) {
      clearPasswordRecoveryPending();
      setBootError(e instanceof Error ? e.message : String(e));
    } finally {
      setBooting(false);
    }
  }, []);

  useEffect(() => {
    void establishSession();
  }, [establishSession]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = passwordSchema.safeParse({ password, confirm });
    if (!parsed.success) {
      const fe = parsed.error.flatten();
      toast.error(fe.fieldErrors.confirm?.[0] ?? fe.fieldErrors.password?.[0] ?? "تحقق من الحقول");
      return;
    }
    setBusy(true);
    try {
      const sb = getSupabase();
      const { error } = await sb.auth.updateUser({ password: parsed.data.password });
      if (error) {
        toast.error(error.message);
        return;
      }
      passwordSavedRef.current = true;
      setPasswordSaved(true);
      clearPasswordRecoveryPending();
      toast.success("تم حفظ كلمة المرور. يمكنك تسجيل الدخول للوحة الآن.", { duration: 8_000 });
      try {
        await signOut();
      } catch {
        /* كلمة المرور محفوظة — تسجيل الخروج اختياري قبل الدخول من /login */
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "تعذّر تحديث كلمة المرور");
    } finally {
      setBusy(false);
    }
  }

  if (passwordSaved) {
    const appHref = mobileAppDownloadHref();
    return (
      <div
        className="relative flex min-h-screen items-center justify-center bg-background p-6"
        dir="rtl"
      >
        <Card className="w-full max-w-md border-border shadow-elev-lg">
          <CardHeader className="space-y-3 pb-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow">
              <KeyRound className="h-6 w-6" aria-hidden />
            </div>
            <CardTitle className="text-xl">تم تحديث كلمة المرور</CardTitle>
            <CardDescription className="text-pretty text-base leading-relaxed">
              استخدم بريدك وكلمة المرور الجديدة في صفحة تسجيل دخول لوحة الإدارة.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button
              type="button"
              disabled={leaving}
              className="w-full bg-gradient-brand text-primary-foreground hover:opacity-95"
              onClick={() => void goToLogin()}
            >
              {leaving ? "جاري التوجيه…" : "تسجيل الدخول للوحة"}
            </Button>
            {appHref ? (
              <Button asChild variant="outline" className="w-full">
                <a href={appHref} target="_blank" rel="noopener noreferrer">
                  تطبيق مهلة على الجوال
                </a>
              </Button>
            ) : null}
            <p className="text-center text-xs text-muted-foreground">
              يمكنك إغلاق هذه النافذة بعد تسجيل الدخول.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background p-6" dir="rtl">
        <p className="text-sm text-muted-foreground">جاري التحقق من الرابط…</p>
      </div>
    );
  }

  if (bootError !== null || !sessionReady) {
    return (
      <div
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6"
        dir="rtl"
      >
        <Card className="w-full max-w-md border-destructive/30 shadow-elev-lg">
          <CardHeader className="space-y-2 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-destructive/15 text-destructive">
              <KeyRound className="h-6 w-6" aria-hidden />
            </div>
            <CardTitle className="text-xl">تعذّر إكمال الاستعادة</CardTitle>
            <CardDescription className="text-pretty">
              {bootError ?? "انتهت صلاحية جلسة الاستعادة. اطلب رابطاً جديداً من صفحة تسجيل الدخول."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-center text-sm text-muted-foreground">
              <button
                type="button"
                className="text-primary underline"
                disabled={leaving}
                onClick={() => void goToLogin()}
              >
                العودة لتسجيل الدخول
              </button>
              {" — "}
              واطلب رابط استعادة جديد من «نسيت كلمة المرور؟»
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center bg-background p-6"
      dir="rtl"
    >
      <Card className="w-full max-w-md border-border shadow-elev-lg">
        <CardHeader className="space-y-3 pb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow">
            <KeyRound className="h-6 w-6" aria-hidden />
          </div>
          <CardTitle className="text-xl">تعيين كلمة مرور جديدة</CardTitle>
          <CardDescription className="text-pretty">
            أدخل كلمة المرور الجديدة مرتين ثم احفظ. بعدها ارجع لصفحة تسجيل دخول لوحة الإدارة.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={onSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="new-password">كلمة المرور الجديدة</Label>
              <div className="relative" dir="ltr">
                <Input
                  id="new-password"
                  type={showPw ? "text" : "password"}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-background pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPw((v) => !v)}
                  aria-label={showPw ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                >
                  {showPw ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </Button>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirm-password">تأكيد كلمة المرور</Label>
              <Input
                id="confirm-password"
                dir="ltr"
                type={showPw ? "text" : "password"}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="bg-background"
              />
            </div>
            <Button
              disabled={busy}
              type="submit"
              className="w-full bg-gradient-brand text-primary-foreground hover:opacity-95"
            >
              {busy ? "جاري الحفظ…" : "حفظ كلمة المرور"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
