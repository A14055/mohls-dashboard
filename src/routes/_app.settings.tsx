import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Save, MessageCircle, Phone, Mail, Rows3 } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { SectionCard } from "@/shared/components/SectionCard";
import { Switch } from "@/components/ui/switch";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { canEditAppSettings } from "@/core/auth/permissions";
import { useAdminAuth } from "@/core/context/AdminAuthContext";
import type {
  ContactsSettings,
  FeaturesSettings,
  LegalDocumentsSettings,
  MobileSectionsSettings,
} from "@/core/services/settings.service";
import {
  defaultLegalDocuments,
  fetchAdminSettings,
  upsertSettingsKey,
} from "@/core/services/settings.service";
import { LegalDocumentsSection } from "@/features/settings/legal-documents-section";
import { insertActivityLog } from "@/core/services/activity.service";
import { toast } from "sonner";
import { getSupabase } from "@/lib/supabase";

export const Route = createFileRoute("/_app/settings")({ component: SettingsPage });

function SettingsPage() {
  const qc = useQueryClient();
  const { profileId, role } = useAdminAuth();
  const canSave = profileId != null && role != null && canEditAppSettings(role);

  const remote = useQuery({
    queryKey: ["settings", "bundle"],
    queryFn: () => fetchAdminSettings(getSupabase()),
  });

  const [appOn, setAppOn] = useState(true);
  const [contacts, setContacts] = useState<ContactsSettings>({
    support_whatsapp: "",
    support_phone: "",
    support_email: "",
    telegram_handle: "",
    welcome_message: "",
  });
  const [features, setFeatures] = useState<FeaturesSettings>({
    favorites: true,
    financing: true,
    reviews: false,
    referral: true,
  });
  const [mobileSections, setMobileSections] = useState<MobileSectionsSettings>({
    show_horizontal_offices: true,
    show_rating: false,
  });
  const [legal, setLegal] = useState<LegalDocumentsSettings>(defaultLegalDocuments());

  useEffect(() => {
    const d = remote.data;
    if (!d) return;
    setAppOn(d.app_enabled);
    setContacts((prev) => ({ ...prev, ...d.contacts }));
    setFeatures((prev) => ({ ...prev, ...d.features }));
    setMobileSections((prev) => ({ ...prev, ...d.mobile_sections }));
    setLegal((prev) => ({ ...prev, ...d.legal }));
  }, [remote.data]);

  const saveM = useMutation({
    mutationFn: async () => {
      if (!profileId) {
        throw new Error("لم يتم تحديد هوية المستخدم — أعد تسجيل الدخول.");
      }
      const sb = getSupabase();
      const trimmedContacts: ContactsSettings = {
        support_whatsapp: contacts.support_whatsapp.trim(),
        support_phone: contacts.support_phone.trim(),
        support_email: contacts.support_email.trim(),
        telegram_handle: contacts.telegram_handle.trim(),
        welcome_message: contacts.welcome_message.trim(),
      };
      await upsertSettingsKey(sb, "app.status", { enabled: appOn }, profileId);
      await upsertSettingsKey(sb, "app.contacts", trimmedContacts as unknown as Record<string, unknown>, profileId);
      await upsertSettingsKey(sb, "app.features", { ...features }, profileId);
      await upsertSettingsKey(sb, "app.mobile_sections", { ...mobileSections }, profileId);
      await upsertSettingsKey(sb, "app.legal", { ...legal }, profileId);
      await insertActivityLog(sb, {
        actor_id: profileId,
        action: "تحديث إعدادات التطبيق",
        entity_type: "settings",
        entity_id: "app",
        entity_name: "لوحة الإدارة",
        metadata: {},
      });
    },
    onSuccess: async () => {
      toast.success("تم حفظ الإعدادات بنجاح");
      await qc.invalidateQueries({ queryKey: ["settings", "bundle"] });
      await qc.invalidateQueries({ queryKey: ["activity"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const busy = remote.isLoading || saveM.isPending;

  return (
    <div className="space-y-6">
      {/* حالة التطبيق — مخفي من لوحة الإدارة (القيمة تُحفظ كما هي عند الحفظ) */}

      <SectionCard title="إعدادات التواصل" description="القنوات الافتراضية للتواصل">
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            icon={MessageCircle}
            label="رقم واتساب الدعم"
            value={contacts.support_whatsapp}
            onChange={(v) => setContacts((c) => ({ ...c, support_whatsapp: v }))}
            disabled={!canSave || busy}
          />
          <Field
            icon={Phone}
            label="رقم خدمة العملاء"
            value={contacts.support_phone}
            onChange={(v) => setContacts((c) => ({ ...c, support_phone: v }))}
            disabled={!canSave || busy}
          />
          <Field
            icon={Mail}
            label="البريد الإلكتروني للدعم"
            value={contacts.support_email}
            onChange={(v) => setContacts((c) => ({ ...c, support_email: v }))}
            disabled={!canSave || busy}
          />
          <Field
            icon={MessageCircle}
            label="قناة التليجرام"
            value={contacts.telegram_handle}
            onChange={(v) => setContacts((c) => ({ ...c, telegram_handle: v }))}
            disabled={!canSave || busy}
          />
        </div>
        {/* رسالة الترحيب الافتراضية — مخفية من الواجهة
        <div className="mt-5 space-y-2">
          <Label className="text-xs">رسالة الترحيب الافتراضية</Label>
          <Textarea
            disabled={!canSave || busy}
            className="mt-2"
            rows={3}
            value={contacts.welcome_message}
            onChange={(e) => setContacts((c) => ({ ...c, welcome_message: e.target.value }))}
          />
        </div>
        */}
      </SectionCard>

      <SectionCard
        title="واجهة التطبيق (المستخدم)"
        description="تتحكم في أقسام الشاشة الرئيسية للموبايل."
      >
        <ul className="divide-y divide-border">
          <li className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Rows3 className="h-4 w-4" />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">قسم المكاتب الأفقي</p>
                <p className="text-xs text-muted-foreground">
                  شريط «مقدّمو خدمات مميّزون» الأفقي في الصفحة الرئيسية للموبايل
                </p>
              </div>
            </div>
            <Switch
              disabled={!canSave || busy}
              checked={mobileSections.show_horizontal_offices}
              onCheckedChange={(v) =>
                setMobileSections((s) => ({ ...s, show_horizontal_offices: v }))
              }
            />
          </li>
          {/* نجوم التقييم في البطاقات — مخفية من الواجهة
          <li className="flex items-center justify-between py-4 first:pt-0 last:pb-0">
            ...
          </li>
          */}
        </ul>
      </SectionCard>

      <LegalDocumentsSection value={legal} onChange={setLegal} disabled={!canSave || busy} />

      {/* مزايا التطبيق — مخفية من لوحة الإدارة (القيم تُحفظ كما هي عند الحفظ) */}

      <div className="flex flex-wrap justify-end gap-3">
        {!canSave ? (
          <p className="text-xs text-muted-foreground">
            فقط حساب مدير عام يمكنه تعديل هذه البيانات (RLS + واجهة).
          </p>
        ) : null}
        <Button
          disabled={!canSave || busy}
          onClick={() => saveM.mutate()}
          className="bg-gradient-brand text-primary-foreground hover:opacity-95"
        >
          <Save className="me-2 h-4 w-4" /> حفظ التغييرات
        </Button>
      </div>
    </div>
  );
}

function Field({
  icon: Icon,
  label,
  value,
  onChange,
  disabled,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <div>
      <Label className="text-xs">{label}</Label>
      <div className="relative mt-2">
        <Icon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground pointer-events-none" />
        <Input
          dir="ltr"
          disabled={disabled}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="pl-10 pr-3 text-left num bg-background"
        />
      </div>
    </div>
  );
}
