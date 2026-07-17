import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Headset, Mail, MessageCircle, Phone, Send } from "lucide-react";
import type { LucideIcon } from "lucide-react";

import {
  defaultContacts,
  fetchAdminSettings,
  type ContactsSettings,
} from "@/core/services/settings.service";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/support")({
  component: SupportPage,
  head: () => ({
    meta: [
      { title: "مهلة لينك | الدعم الفني" },
      {
        name: "description",
        content: "تواصل مع فريق دعم مهلة لينك عبر واتساب أو الهاتف أو البريد الإلكتروني.",
      },
    ],
  }),
});

function whatsappHref(number: string): string {
  return `https://wa.me/${number.replace(/\D/g, "")}`;
}

function telegramHref(handle: string): string {
  return `https://t.me/${handle.replace(/^@/, "")}`;
}

function SupportPage() {
  // Public page (Apple App Review requirement): always render usable contact
  // info even if the settings fetch fails, by falling back to defaults.
  const { data } = useQuery({
    queryKey: ["public", "support-contacts"],
    queryFn: () => fetchAdminSettings(getSupabase()),
    retry: 1,
  });
  const contacts: ContactsSettings = data?.contacts ?? defaultContacts();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6" dir="rtl">
      <Card className="w-full max-w-lg border-border shadow-elev-lg">
        <CardHeader className="space-y-3 pb-6 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-brand text-primary-foreground shadow-glow">
            <Headset className="h-6 w-6" aria-hidden />
          </div>
          <CardTitle className="text-xl">الدعم الفني — مهلة لينك</CardTitle>
          <CardDescription className="text-pretty">
            لأي استفسار أو مشكلة في تطبيق مهلة أو لوحة الإدارة، تواصل معنا عبر إحدى القنوات
            التالية وسنرد عليك في أقرب وقت.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <SupportChannel
            icon={MessageCircle}
            label="واتساب الدعم"
            value={contacts.support_whatsapp}
            href={whatsappHref(contacts.support_whatsapp)}
          />
          <SupportChannel
            icon={Phone}
            label="هاتف خدمة العملاء"
            value={contacts.support_phone}
            href={`tel:${contacts.support_phone}`}
          />
          <SupportChannel
            icon={Mail}
            label="البريد الإلكتروني"
            value={contacts.support_email}
            href={`mailto:${contacts.support_email}`}
          />
          <SupportChannel
            icon={Send}
            label="قناة التليجرام"
            value={contacts.telegram_handle}
            href={telegramHref(contacts.telegram_handle)}
          />

          <p className="pt-4 text-center text-xs text-muted-foreground">
            ساعات العمل: الأحد – الخميس، 9 صباحاً حتى 6 مساءً (بتوقيت الرياض).
          </p>
          <p className="text-center text-xs">
            <Link to="/login" className="text-primary hover:underline">
              العودة لتسجيل الدخول
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

function SupportChannel({
  icon: Icon,
  label,
  value,
  href,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  href: string;
}) {
  if (!value.trim()) return null;
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-3 transition-colors hover:bg-accent"
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-muted-foreground">{label}</span>
        <span className="num block truncate text-sm font-semibold text-foreground" dir="ltr">
          {value}
        </span>
      </span>
    </a>
  );
}
