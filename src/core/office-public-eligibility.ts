import type { OfficeModerationStatus } from "@/core/types/database";

import { REQUIRED_OFFICE_DOCUMENT_KEYS } from "@/core/office-document-labels";

export type PublicListingEligibility = {
  /** Shown in public marketplace (directory) when true. */
  wouldAppearInMarketplace: boolean;
  /** User-facing explanation lines (Arabic). */
  blockers: string[];
  /** Required document keys still missing. */
  missingRequiredDocs: string[];
  /** Profile completeness hints (Arabic). */
  profileGaps: string[];
};

/**
 * Mirrors mobile listing intent: approved + published + not suspended.
 * Document/profile checks are advisory for admins (not enforced server-side here).
 */
export function computePublicListingEligibility(params: {
  moderationStatus: OfficeModerationStatus;
  visibilityPublished: boolean;
  uploadedDocumentKeys: readonly string[];
  hasDescription: boolean;
  hasWhatsapp: boolean;
  hasCity: boolean;
  hasLogo: boolean;
  hasCover: boolean;
  categoriesCount: number;
  financingTypesCount: number;
}): PublicListingEligibility {
  const blockers: string[] = [];
  const profileGaps: string[] = [];

  if (params.moderationStatus === "suspended") {
    blockers.push("المكتب موقوف — لا يظهر في السوق.");
  } else if (params.moderationStatus === "rejected") {
    blockers.push("حالة الاعتبار: مرفوض — لا يظهر في السوق.");
  } else if (params.moderationStatus !== "approved") {
    blockers.push("لم يُعتمد المكتب بعد — لا يظهر في السوق حتى الاعتماد.");
  }

  if (!params.visibilityPublished) {
    blockers.push("خيار «النشر في السوق» غير مفعّل — حتى مع الاعتماد لن يظهر للعملاء.");
  }

  const missingRequiredDocs = REQUIRED_OFFICE_DOCUMENT_KEYS.filter(
    (k) => !params.uploadedDocumentKeys.includes(k),
  );
  if (missingRequiredDocs.length > 0) {
    profileGaps.push("وثائق إلزامية ناقصة لمعايير المراجعة الداخلية.");
  }
  if (!params.hasWhatsapp) profileGaps.push("لا يوجد رقم واتساب — زر التواصل في التطبيق لن يكون مكتملاً.");
  if (!params.hasCity) profileGaps.push("المدينة غير مربوطة — قد يظهر المكتب بدون سياق جغرافي.");
  if (!params.hasDescription) profileGaps.push("الوصف فارغ — بطاقة المكتب ستبدو ناقصة.");
  if (!params.hasLogo) profileGaps.push("لا يوجد شعار — التطبيق قد يعرض بديلاً بصرياً.");
  if (!params.hasCover) profileGaps.push("لا توجد صورة غلاف — صفحة التفاصيل ستبدو أقل جاذبية.");
  if (params.categoriesCount < 1) profileGaps.push("لا توجد تصنيفات — التصفية في التطبيق لن تربط المكتب بفئات.");
  if (params.financingTypesCount < 1)
    profileGaps.push("لا توجد أنواع خدمة — بطاقة المكتب لن تعرض مسارات الخدمة بوضوح.");

  const wouldAppearInMarketplace =
    params.moderationStatus === "approved" && params.visibilityPublished;

  return {
    wouldAppearInMarketplace,
    blockers,
    missingRequiredDocs,
    profileGaps,
  };
}
