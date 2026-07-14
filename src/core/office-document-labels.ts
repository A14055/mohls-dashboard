/** Keys aligned with mobile `office_documents.document_key`. */
export const OFFICE_DOCUMENT_KEYS = {
  commercialRegistry: "commercial_registry",
  license: "license",
  nationalId: "national_id",
  other: "other",
} as const;

/** Minimum set admins expect before approving (business rule — mirror mobile onboarding). */
export const REQUIRED_OFFICE_DOCUMENT_KEYS: readonly string[] = [
  OFFICE_DOCUMENT_KEYS.commercialRegistry,
  OFFICE_DOCUMENT_KEYS.license,
  OFFICE_DOCUMENT_KEYS.nationalId,
];

export const OFFICE_DOCUMENT_LABEL_AR: Record<string, string> = {
  commercial_registry: "سجل تجاري",
  license: "رخصة",
  national_id: "هوية",
  other: "أخرى",
};

export function documentKeyLabelAr(key: string): string {
  return OFFICE_DOCUMENT_LABEL_AR[key] ?? key;
}
