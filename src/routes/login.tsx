import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { z } from "zod";
import { Eye, EyeOff, Headset, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { useAdminAuth } from "@/core/context/AdminAuthContext";
import { insertActivityLog } from "@/core/services/activity.service";
import {
  fetchAdminSelf,
  recordAdminLoginTouch,
  signInWithEmail,
} from "@/core/services/auth.service";
import { requestDashboardPasswordResetFn } from "@/rpc/request-password-reset.server";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/login")({
  component: LoginPage,
});

const schema = z.object({
  email: z.string().email("البريد غير صالح"),
  password: z.string().min(6, "كلمة المرور قصيرة جداً"),
});

function LoginPage() {
  const { status } = useAdminAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [forgotOpen, setForgotOpen] = useState(false);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotBusy, setForgotBusy] = useState(false);
  const runPasswordReset = useServerFn(requestDashboardPasswordResetFn);

  useEffect(() => {
    if (status === "ready") void nav({ to: "/", replace: true });
    if (status === "recovery") {
      const u = new URL(window.location.href);
      const onResetFlow =
        u.pathname === "/reset-password" ||
        u.searchParams.has("code") ||
        u.searchParams.get("type") === "recovery" ||
        u.hash.includes("type=recovery") ||
        u.hash.includes("access_token");
      if (onResetFlow) void nav({ to: "/reset-password", replace: true });
    }
  }, [nav, status]);

  async function sendResetEmail(e: React.FormEvent) {
    e.preventDefault();
    const parsed = z.string().email("البريد غير صالح").safeParse(forgotEmail.trim());
    if (!parsed.success) {
      toast.error(parsed.error.flatten().formErrors[0] ?? "تحقق من البريد");
      return;
    }
    setForgotBusy(true);
    try {
      await runPasswordReset({
        data: {
          email: parsed.data,
          requestOrigin: window.location.origin,
        },
      });
      toast.success("تم إرسال رابط إعادة تعيين كلمة المرور إلى بريدك.");
      setForgotOpen(false);
    } catch (err: unknown) {
      const msg =
        err && typeof err === "object" && "message" in err
          ? String((err as { message: string }).message)
          : "تعذّر إرسال البريد";
      toast.error(msg);
    } finally {
      setForgotBusy(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = schema.safeParse({ email: email.trim(), password });
    if (!parsed.success) {
      toast.error(
        parsed.error.flatten().fieldErrors.password?.[0] ??
          parsed.error.flatten().fieldErrors.email?.[0] ??
          "تحقق من الحقول",
      );
      return;
    }
    setBusy(true);
    try {
      const sb = getSupabase();
      await signInWithEmail(sb, parsed.data.email, parsed.data.password);

      const { data } = await sb.auth.getUser();
      const uid = data.user?.id;
      if (!uid) throw new Error("auth_user_missing");

      const adm = await fetchAdminSelf(sb, uid);
      if (!adm) {
        await sb.auth.signOut();
        toast.error("هذا الحساب ليس لديه صلاحية لوحة الإدارة.");
        return;
      }

      try {
        await recordAdminLoginTouch(sb, uid);
      } catch {
        /* do not block dashboard if last_active update hits RLS noise */
      }

      try {
        await insertActivityLog(sb, {
          actor_id: uid,
          action: "تسجيل دخول لوحة الإدارة",
          entity_type: "auth",
          entity_id: uid,
          entity_name: adm.profile.display_name ?? adm.profile.email ?? "مدير",
          metadata: {},
        });
      } catch {
        /* audit log is best-effort */
      }

      toast.success("مرحباً بعودتك");
      void nav({ to: "/", replace: true });
    } catch (err: unknown) {
      let msg = "فشل تسجيل الدخول";
      if (err && typeof err === "object" && "message" in err) {
        msg = String((err as { message: string }).message);
      }
      if (msg.includes("Database error querying schema") || msg.includes("unexpected_failure")) {
        msg =
          "مصادقة Supabase تفشل على الخادم (500؛ ليس بسبب كلمة المرور فقط). جرّب في SQL Editor: supabase/manual/fix_auth_token_nulls.sql، أو مشروعًا جديدًا + ميجريشنات؛ بعد نجاح تسجيل الدخول: npm run bootstrap:admin.";
      }
      toast.error(msg);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="relative flex min-h-screen items-center justify-center bg-background p-6"
      dir="rtl"
    >
      <Card className="w-full max-w-md border-border shadow-elev-lg">
        <CardHeader className="space-y-3 pb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow">
            <Sparkles className="h-6 w-6" aria-hidden />
          </div>
          <CardTitle className="text-xl">تسجيل دخول المدراء</CardTitle>
          <CardDescription className="text-pretty">
            لوحة مهلة لينك — حساب له صفحة في جدول <span className="num">admins</span> فقط.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={submit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">البريد الإلكتروني</Label>
              <Input
                id="email"
                dir="ltr"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                className="bg-background"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">كلمة المرور</Label>
              <div className="relative" dir="ltr">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="bg-background pr-10"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="absolute right-1 top-1/2 h-8 w-8 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "إخفاء كلمة المرور" : "إظهار كلمة المرور"}
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden />
                  )}
                </Button>
              </div>
              <div className="flex justify-end">
                <button
                  type="button"
                  className="text-xs text-primary hover:underline"
                  onClick={() => {
                    setForgotEmail(email.trim());
                    setForgotOpen(true);
                  }}
                >
                  نسيت كلمة المرور؟
                </button>
              </div>
            </div>
            <Button
              disabled={busy}
              type="submit"
              className="w-full bg-gradient-brand text-primary-foreground hover:opacity-95"
            >
              {busy ? "جاري الدخول…" : "دخول"}
            </Button>
          </form>

          {forgotOpen ? (
            <form onSubmit={sendResetEmail} className="mt-6 space-y-4 border-t border-border pt-6">
              <p className="text-sm font-medium text-foreground">استعادة كلمة المرور</p>
              <p className="text-xs text-muted-foreground text-pretty">
                سيصلك رابط على بريدك لتعيين كلمة مرور جديدة.
              </p>
              <div className="space-y-2">
                <Label htmlFor="forgot-email">البريد</Label>
                <Input
                  id="forgot-email"
                  dir="ltr"
                  type="email"
                  autoComplete="email"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                />
              </div>
              <div className="flex gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="flex-1"
                  onClick={() => setForgotOpen(false)}
                >
                  إلغاء
                </Button>
                <Button
                  type="submit"
                  disabled={forgotBusy}
                  className="flex-1 bg-gradient-brand text-primary-foreground hover:opacity-95"
                >
                  {forgotBusy ? "جاري الإرسال…" : "إرسال الرابط"}
                </Button>
              </div>
            </form>
          ) : null}

          <div className="mt-6 border-t border-border pt-4 text-center">
            <Link
              to="/support"
              className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
            >
              <Headset className="h-4 w-4" aria-hidden />
              الدعم الفني — تواصل معنا
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
