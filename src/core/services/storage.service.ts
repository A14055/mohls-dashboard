import type { SupabaseClient } from "@supabase/supabase-js";

/** Private bucket uploads — path must stay consistent with Storage RLS. */
export const OFFICE_IMAGE_PREFIX = "offices";

export function officeLogoPath(officeId: string, fileName: string): string {
  const safeName = fileName.replace(/[^\w.-]+/g, "_");
  return `${OFFICE_IMAGE_PREFIX}/${officeId}/logo_${Date.now()}_${safeName}`;
}

export function officeDocumentPath(officeId: string, fileName: string): string {
  const safeName = fileName.replace(/[^\w.-]+/g, "_");
  return `${OFFICE_IMAGE_PREFIX}/${officeId}/documents/${Date.now()}_${safeName}`;
}

export async function uploadOfficeLogo(params: {
  sb: SupabaseClient;
  officeId: string;
  file: File;
  onProgress?: (pct: number) => void;
}): Promise<{ path: string; publicUrl?: string }> {
  const path = officeLogoPath(params.officeId, params.file.name);
  const { error } = await params.sb.storage
    .from("office-images")
    .upload(path, params.file, { cacheControl: "3600", upsert: true });
  params.onProgress?.(100);
  if (error) throw error;
  return { path };
}

export async function uploadOfficeDocument(params: {
  sb: SupabaseClient;
  officeId: string;
  file: File;
}): Promise<string> {
  const path = officeDocumentPath(params.officeId, params.file.name);
  const { error } = await params.sb.storage.from("office-documents").upload(path, params.file, {
    cacheControl: "3600",
    upsert: false,
  });
  if (error) throw error;
  return path;
}

export async function createSignedBucketUrl(
  sb: SupabaseClient,
  bucket: string,
  storagePath: string,
  expiresSec = 3600,
): Promise<string> {
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(storagePath, expiresSec);
  if (error) throw error;
  return data.signedUrl;
}

export async function removeStorageObject(
  sb: SupabaseClient,
  bucket: string,
  storagePath: string,
): Promise<void> {
  const { error } = await sb.storage.from(bucket).remove([storagePath]);
  if (error) throw error;
}

const BANNERS_BUCKET = "banners";
const APP_LEGAL_BUCKET = "app-legal";

export type AppLegalKind = "privacy" | "terms";

export function appLegalObjectPath(kind: AppLegalKind, fileName: string): string {
  const safeName = fileName.replace(/[^\w.-]+/g, "_");
  return `${kind}/${Date.now()}_${safeName}`;
}

/** Upload to public `app-legal` bucket; returns URL for mobile + metadata path. */
export async function uploadAppLegalDocument(params: {
  sb: SupabaseClient;
  kind: AppLegalKind;
  file: File;
  maxBytes?: number;
}): Promise<{ path: string; publicUrl: string }> {
  const maxBytes = params.maxBytes ?? 5_000_000;
  if (params.file.size > maxBytes) {
    throw new Error(`حجم الملف يتجاوز ${Math.round(maxBytes / 1_000_000)} ميجابايت`);
  }
  const path = appLegalObjectPath(params.kind, params.file.name);
  const { error } = await params.sb.storage.from(APP_LEGAL_BUCKET).upload(path, params.file, {
    cacheControl: "3600",
    upsert: true,
  });
  if (error) throw error;
  const { data } = params.sb.storage.from(APP_LEGAL_BUCKET).getPublicUrl(path);
  return { path, publicUrl: data.publicUrl };
}

export function bannerObjectPath(fileName: string): string {
  const safeName = fileName.replace(/[^\w.-]+/g, "_");
  return `admin/${Date.now()}_${safeName}`;
}

/** Upload to public `banners` bucket; returns URL suitable for `banners.image_url`. */
export async function uploadBannerImage(params: {
  sb: SupabaseClient;
  file: File;
  maxBytes?: number;
  onProgress?: (pct: number) => void;
}): Promise<{ path: string; publicUrl: string }> {
  const maxBytes = params.maxBytes ?? 2_500_000;
  if (params.file.size > maxBytes) {
    throw new Error(`حجم الملف يتجاوز ${Math.round(maxBytes / 1_000_000)} ميجابايت`);
  }
  if (!params.file.type.startsWith("image/")) {
    throw new Error("يُسمح برفع صور فقط (image/*)");
  }
  const path = bannerObjectPath(params.file.name);
  const { error } = await params.sb.storage.from(BANNERS_BUCKET).upload(path, params.file, {
    cacheControl: "3600",
    upsert: false,
  });
  params.onProgress?.(100);
  if (error) throw error;
  const { data } = params.sb.storage.from(BANNERS_BUCKET).getPublicUrl(path);
  if (!data?.publicUrl) {
    throw new Error("تعذّر إنشاء رابط العرض للصورة");
  }
  return { path, publicUrl: data.publicUrl };
}
