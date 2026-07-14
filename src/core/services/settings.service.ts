import type { SupabaseClient } from "@supabase/supabase-js";

export type ContactsSettings = {
  support_whatsapp: string;
  support_phone: string;
  support_email: string;
  telegram_handle: string;
  welcome_message: string;
};

export type FeaturesSettings = {
  favorites: boolean;
  financing: boolean;
  reviews: boolean;
  referral: boolean;
};

export type MobileSectionsSettings = {
  show_horizontal_offices: boolean;
  show_rating: boolean;
};

export type LegalDocumentSlot = {
  body_ar: string;
  file_path?: string | null;
  public_url?: string | null;
};

export type LegalDocumentsSettings = {
  privacy_policy: LegalDocumentSlot;
  terms_and_conditions: LegalDocumentSlot;
};

export type AdminUiSettings = {
  app_enabled: boolean;
  contacts: ContactsSettings;
  features: FeaturesSettings;
  mobile_sections: MobileSectionsSettings;
  legal: LegalDocumentsSettings;
};

const DEFAULT_CONTACTS: ContactsSettings = {
  support_whatsapp: "+966500000000",
  support_phone: "+966112223344",
  support_email: "support@muhla.link",
  telegram_handle: "@muhla_link",
  welcome_message: "أهلاً بكم في مهلة لينك، يسعدنا تواصلكم مع المكتب.",
};

const DEFAULT_MOBILE_SECTIONS: MobileSectionsSettings = {
  show_horizontal_offices: true,
  show_rating: false,
};

const DEFAULT_FEATURES: FeaturesSettings = {
  favorites: true,
  financing: true,
  reviews: false,
  referral: true,
};

const DEFAULT_LEGAL: LegalDocumentsSettings = {
  privacy_policy: {
    body_ar:
      "نلتزم بحماية بياناتك وفق الأنظمة المعمول بها. لا نبيع بياناتك لأطراف ثالثة. " +
      "يُنصح بمراجعة مكاتب التمويل مباشرة لشروط الخصوصية الخاصة بكل جهة.",
    file_path: null,
    public_url: null,
  },
  terms_and_conditions: {
    body_ar:
      "باستخدام التطبيق فإنك توافق على أن المعلومات معروضة كمرجع فقط وأن أي عقد " +
      "أو التزام مالي يكون بينك وبين الجهة الممولة دون مسؤولية مهلة لينك عن نتائج الموافقات.",
    file_path: null,
    public_url: null,
  },
};

async function loadJson<T>(sb: SupabaseClient, key: string, fallback: T): Promise<T> {
  const { data, error } = await sb
    .from("app_settings")
    .select("value")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  if (!data?.value) return fallback;
  return { ...fallback, ...(data.value as object) } as T;
}

export async function fetchAdminSettings(sb: SupabaseClient): Promise<AdminUiSettings> {
  const [appBlob, contacts, features, mobileSections, legal] = await Promise.all([
    loadJson<{ enabled?: boolean }>(sb, "app.status", { enabled: true }),
    loadJson<ContactsSettings>(sb, "app.contacts", DEFAULT_CONTACTS),
    loadJson<FeaturesSettings>(sb, "app.features", DEFAULT_FEATURES),
    loadJson<MobileSectionsSettings>(sb, "app.mobile_sections", DEFAULT_MOBILE_SECTIONS),
    loadJson<LegalDocumentsSettings>(sb, "app.legal", DEFAULT_LEGAL),
  ]);

  return {
    app_enabled: appBlob.enabled !== false,
    contacts: contacts,
    features,
    mobile_sections: mobileSections,
    legal,
  };
}

export async function upsertSettingsKey(
  sb: SupabaseClient,
  key: string,
  value: Record<string, unknown>,
  actorProfileId: string,
): Promise<void> {
  // `.select()` is intentional: when RLS silently rejects an upsert PostgREST
  // returns 0 rows with `error: null`. Without the select+length check below
  // the UI would show "saved" while nothing was persisted (Supabase-JS RLS
  // gotcha). We surface that case as a visible error instead.
  const { data, error } = await sb
    .from("app_settings")
    .upsert(
      {
        key,
        value: value as never,
        updated_at: new Date().toISOString(),
        updated_by: actorProfileId,
      },
      { onConflict: "key" },
    )
    .select("key");
  if (error) throw error;
  if (!data || data.length === 0) {
    throw new Error(
      `تعذّر حفظ "${key}" — قاعدة البيانات رفضت التحديث (RLS). تأكّد من تسجيل الدخول بحساب «مدير عام» (super_admin) وأن صف admins نشط.`,
    );
  }
}

export function defaultContacts(): ContactsSettings {
  return { ...DEFAULT_CONTACTS };
}

export function defaultFeatures(): FeaturesSettings {
  return { ...DEFAULT_FEATURES };
}

export function defaultLegalDocuments(): LegalDocumentsSettings {
  return {
    privacy_policy: { ...DEFAULT_LEGAL.privacy_policy },
    terms_and_conditions: { ...DEFAULT_LEGAL.terms_and_conditions },
  };
}
