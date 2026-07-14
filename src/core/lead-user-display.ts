/** Supabase / GoTrue placeholder domains — never show in admin UI. */
const PLACEHOLDER_EMAIL_MARKERS = ["@clients-phone.invalid", "@phone."];

export function isPlaceholderEmail(email: string | null | undefined): boolean {
  if (email == null || typeof email !== "string") return true;
  const t = email.trim().toLowerCase();
  if (!t) return true;
  return PLACEHOLDER_EMAIL_MARKERS.some((m) => t.includes(m));
}

export function normalizeDisplayField(value: string | null | undefined): string | null {
  const t = value?.trim();
  return t && t.length > 0 ? t : null;
}

export type ProfileIdentity = {
  display_name?: string | null;
  phone?: string | null;
  email?: string | null;
};

export type LeadUserDisplay = {
  /** Main line: full name, phone, or real email (never UUIDs or placeholder emails). */
  primary: string;
  /** Sub line: phone, email, or alternate when primary uses name. */
  secondary: string | null;
  /** 1–2 characters for avatar circle (Arabic / Latin / digits). */
  initials: string;
  /** Lead has no `user_id` (anonymous / pre-account touch). */
  isGuest: boolean;
  /** Combined text for table search and CSV export helpers. */
  searchText: string;
};

function initialsFrom(
  name: string | null,
  phone: string | null,
  email: string | null,
  isGuest: boolean,
): string {
  if (isGuest) return "ز";
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      const a = parts[0]?.[0] ?? "";
      const b = parts[parts.length - 1]?.[0] ?? "";
      const pair = (a + b).trim();
      if (pair) return pair.length > 2 ? pair.slice(0, 2) : pair;
    }
    const one = parts[0] ?? name;
    return one.slice(0, 2);
  }
  if (phone) {
    const digits = phone.replace(/\D/g, "");
    if (digits.length >= 2) return digits.slice(-2);
    return phone.slice(0, 2);
  }
  if (email) return email.slice(0, 2).toUpperCase();
  return "؟";
}

/**
 * Maps `profiles` + `user_id` to admin-friendly lines (no internal emails, no UUID fragments in labels).
 */
export function buildLeadUserDisplay(
  userId: string | null | undefined,
  profile: ProfileIdentity | null | undefined,
): LeadUserDisplay {
  const uid = normalizeDisplayField(userId);
  if (!uid) {
    return {
      primary: "",
      secondary: null,
      initials: "ز",
      isGuest: true,
      searchText: "زائر",
    };
  }

  const name = normalizeDisplayField(profile?.display_name);
  const phone = normalizeDisplayField(profile?.phone);
  const rawEmail = normalizeDisplayField(profile?.email);
  const email = rawEmail && !isPlaceholderEmail(rawEmail) ? rawEmail : null;

  const hasAny = Boolean(name || phone || email);
  if (!hasAny) {
    return {
      primary: "لا توجد بيانات ملف",
      secondary: null,
      initials: "؟",
      isGuest: false,
      searchText: `${uid} حساب`,
    };
  }

  let primary: string;
  let secondary: string | null;

  if (name) {
    primary = name;
    if (phone) secondary = phone;
    else if (email) secondary = email;
    else secondary = null;
  } else if (phone) {
    primary = phone;
    secondary = email;
  } else if (email) {
    primary = email;
    secondary = null;
  } else {
    primary = "لا توجد بيانات ملف";
    secondary = null;
  }

  const initials = initialsFrom(name, phone, email, false);
  const searchText = [name, phone, email, uid].filter(Boolean).join(" ");

  return {
    primary,
    secondary,
    initials,
    isGuest: false,
    searchText,
  };
}
