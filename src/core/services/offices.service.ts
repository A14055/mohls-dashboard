import type { SupabaseClient } from "@supabase/supabase-js";
import { fetchAllRows } from "./fetch-all-rows";

import type { Office, OfficeAdminDetail, OfficeDocumentItem, OfficeLeadRow } from "@/core/types";
import type { ActivityLogRow, OfficeModerationStatus, OfficeRow } from "@/core/types/database";

import { createSignedBucketUrl } from "./storage.service";
import { insertActivityLog } from "./activity.service";

type OfficeJoin = OfficeRow & {
  cities?: { name_ar: string } | null;
  office_financing_types?: { financing_types: { name_ar: string } | null }[] | null;
  office_categories?: { categories: { name_ar: string } | null }[] | null;
  owner_profile?: { email: string | null; display_name: string | null; phone: string | null } | null;
};

async function fetchDocumentKeysGrouped(
  sb: SupabaseClient,
  officeIds: string[],
): Promise<Map<string, Set<string>>> {
  const map = new Map<string, Set<string>>();
  if (officeIds.length === 0) return map;
  const chunk = 150;
  for (let i = 0; i < officeIds.length; i += chunk) {
    const slice = officeIds.slice(i, i + chunk);
    const { data, error } = await sb
      .from("office_documents")
      .select("office_id, document_key")
      .in("office_id", slice);
    if (error) throw error;
    for (const raw of data ?? []) {
      const row = raw as { office_id?: string; document_key?: string };
      if (!row.office_id || !row.document_key) continue;
      if (!map.has(row.office_id)) map.set(row.office_id, new Set());
      map.get(row.office_id)!.add(row.document_key);
    }
  }
  return map;
}

async function tallyLeadsByOffice(sb: SupabaseClient): Promise<Map<string, number>> {
  const data = await fetchAllRows<{ office_id?: string }>((from, to) =>
    sb.from("leads").select("office_id").order("id", { ascending: true }).range(from, to),
  );
  const map = new Map<string, number>();
  for (const raw of data) {
    const oid = (raw as { office_id?: string }).office_id;
    if (!oid) continue;
    map.set(oid, (map.get(oid) ?? 0) + 1);
  }
  return map;
}

function categoryNames(row: OfficeJoin): string[] {
  const oc = row.office_categories ?? [];
  return oc.map((x) => x.categories?.name_ar).filter(Boolean) as string[];
}

function financingTypeNames(row: OfficeJoin): string[] {
  const fts = row.office_financing_types ?? [];
  return fts.map((x) => x.financing_types?.name_ar).filter(Boolean) as string[];
}

function financingLabel(row: OfficeJoin): string {
  const fts = row.office_financing_types ?? [];
  const names = fts.map((x) => x.financing_types?.name_ar).filter(Boolean) as string[];
  if (names.length > 0) return names.join("، ");
  if (Array.isArray(row.tags) && row.tags.length > 0) return row.tags.join("، ");
  return "—";
}

/** Map DB enum to UI statuses (backward compat with pills) */
function mapModeration(status: OfficeModerationStatus): Office["status"] {
  return status === "draft" ||
    status === "submitted" ||
    status === "pending_review" ||
    status === "approved" ||
    status === "rejected" ||
    status === "suspended"
    ? status
    : "draft";
}

export function mapOfficeJoinToUi(
  row: OfficeJoin,
  leadsCount: number,
  docKeys: Set<string> = new Set(),
): Office {
  const cityLabel = row.cities?.name_ar ?? row.city_name_snapshot ?? "—";
  const fin = financingLabel(row);
  const cats = categoryNames(row);
  const finNames = financingTypeNames(row);
  const op = row.owner_profile;
  return {
    id: row.id,
    name: row.name,
    logo: row.logo_url ?? undefined,
    coverUrl: row.cover_image_url ?? undefined,
    whatsapp: row.whatsapp ?? "",
    phone: row.phone ?? undefined,
    city: cityLabel,
    categories: cats,
    financingTypes: finNames,
    ownerEmail: op?.email ?? null,
    ownerDisplayName: op?.display_name ?? null,
    ownerPhone: op?.phone ?? null,
    documentKeysUploaded: Array.from(docKeys),
    updatedAt: row.updated_at,
    serviceType: fin,
    description: row.description ?? "",
    speed: row.is_fast_execution ? "fast" : "medium",
    financing: fin !== "—",
    status: mapModeration(row.moderation_status),
    leadsCount,
    rating: Number(row.rating ?? 0),
    priority: row.priority,
    createdAt: row.created_at,
    reviewNotes: row.review_notes_admin ?? row.review_notes_owner ?? undefined,
    visibilityPublished: row.visibility_published,
  };
}

const OFFICE_LIST_SELECT = `
      *,
      cities(name_ar),
      office_financing_types(financing_types(name_ar)),
      office_categories(categories(name_ar)),
      owner_profile:profiles!offices_owner_id_fkey(email, display_name, phone)
    `;

export async function fetchOfficesAdmin(sb: SupabaseClient): Promise<Office[]> {
  const { data, error } = await sb
    .from("offices")
    .select(OFFICE_LIST_SELECT)
    .order("priority", { ascending: true })
    .order("created_at", { ascending: false });

  if (error) throw error;
  const tallies = await tallyLeadsByOffice(sb);
  const ids = (data ?? []).map((r) => (r as { id: string }).id);
  const keysByOffice = await fetchDocumentKeysGrouped(sb, ids);
  return (data ?? []).map((r) => {
    const id = (r as { id: string }).id;
    return mapOfficeJoinToUi(
      r as unknown as OfficeJoin,
      tallies.get(id) ?? 0,
      keysByOffice.get(id) ?? new Set(),
    );
  });
}

export async function fetchPendingApprovalOffices(sb: SupabaseClient): Promise<Office[]> {
  const { data, error } = await sb
    .from("offices")
    .select(OFFICE_LIST_SELECT)
    .in("moderation_status", ["submitted", "pending_review"])
    .order("submitted_at", { ascending: true, nullsFirst: false });

  if (error) throw error;
  const tallies = await tallyLeadsByOffice(sb);
  const ids = (data ?? []).map((r) => (r as { id: string }).id);
  const keysByOffice = await fetchDocumentKeysGrouped(sb, ids);
  return (data ?? []).map((r) => {
    const id = (r as { id: string }).id;
    return mapOfficeJoinToUi(
      r as unknown as OfficeJoin,
      tallies.get(id) ?? 0,
      keysByOffice.get(id) ?? new Set(),
    );
  });
}

export async function fetchOfficeById(sb: SupabaseClient, id: string): Promise<Office | undefined> {
  const { data, error } = await sb
    .from("offices")
    .select(OFFICE_LIST_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const tallies = await tallyLeadsByOffice(sb);
  const keysByOffice = await fetchDocumentKeysGrouped(sb, [id]);
  return mapOfficeJoinToUi(
    data as unknown as OfficeJoin,
    tallies.get(id) ?? 0,
    keysByOffice.get(id) ?? new Set(),
  );
}

export async function fetchOfficeDocuments(
  sb: SupabaseClient,
  officeId: string,
): Promise<OfficeDocumentItem[]> {
  const { data, error } = await sb
    .from("office_documents")
    .select("id, file_name, storage_path, mime_type, document_key, uploaded_at, review_status")
    .eq("office_id", officeId)
    .order("uploaded_at", { ascending: false });
  if (error) throw error;
  const list = data ?? [];

  const out: OfficeDocumentItem[] = [];

  for (const doc of list) {
    const row = doc as {
      id?: string;
      file_name?: string;
      storage_path?: string;
      mime_type?: string;
      document_key?: string;
      uploaded_at?: string;
      review_status?: string | null;
    };
    const mime = String(row.mime_type ?? "");
    const type: OfficeDocumentItem["type"] = mime.includes("pdf")
      ? "pdf"
      : mime.startsWith("image/")
        ? "image"
        : "file";
    let url = "#";
    if (row.storage_path) {
      try {
        url = await createSignedBucketUrl(sb, "office-documents", row.storage_path, 3600);
      } catch {
        url = "#";
      }
    }
    out.push({
      id: row.id ?? row.storage_path ?? row.file_name ?? crypto.randomUUID(),
      name: row.file_name ?? "ملف",
      url,
      type,
      storagePath: row.storage_path ?? undefined,
      documentKey: row.document_key ?? "other",
      uploadedAt: row.uploaded_at ?? new Date().toISOString(),
      reviewStatus: row.review_status ?? null,
      mimeType: row.mime_type ?? null,
    });
  }

  return out;
}

export async function fetchOfficeAdminDetail(
  sb: SupabaseClient,
  id: string,
): Promise<OfficeAdminDetail | undefined> {
  const { data, error } = await sb
    .from("offices")
    .select(OFFICE_LIST_SELECT)
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return undefined;
  const o = data as unknown as OfficeJoin;
  const { data: owner, error: ownerErr } = await sb
    .from("profiles")
    .select("id, email, display_name, phone")
    .eq("id", o.owner_id)
    .maybeSingle();
  if (ownerErr) throw ownerErr;
  const tallies = await tallyLeadsByOffice(sb);
  const keysMap = await fetchDocumentKeysGrouped(sb, [id]);
  const keys = keysMap.get(id) ?? new Set<string>();
  const prof = owner as {
    id: string;
    email: string | null;
    display_name: string | null;
    phone: string | null;
  } | null;

  return {
    id: o.id,
    ownerId: o.owner_id,
    owner: {
      id: o.owner_id,
      email: prof?.email ?? null,
      displayName: prof?.display_name ?? null,
      phone: prof?.phone ?? null,
    },
    name: o.name,
    slug: o.slug,
    phone: o.phone,
    whatsapp: o.whatsapp,
    cityId: o.city_id,
    cityNameAr: o.cities?.name_ar ?? null,
    cityNameSnapshot: o.city_name_snapshot,
    description: o.description,
    workHoursText: o.work_hours_text ?? null,
    financingConditionsText: o.financing_conditions_text ?? null,
    clientFacingNotes: o.review_notes_owner,
    reviewNotesAdmin: o.review_notes_admin,
    rejectionReason: o.rejection_reason,
    logoUrl: o.logo_url,
    coverImageUrl: o.cover_image_url ?? null,
    galleryImageUrls: Array.isArray(o.gallery_image_urls) ? o.gallery_image_urls : [],
    tags: o.tags ?? [],
    moderationStatus: o.moderation_status as OfficeModerationStatus,
    visibilityPublished: o.visibility_published,
    priority: o.priority,
    rating: Number(o.rating ?? 0),
    isFastExecution: o.is_fast_execution,
    isFeatured: o.is_featured ?? false,
    displayProperties: Array.isArray(o.display_properties) ? o.display_properties : [],
    submittedAt: o.submitted_at,
    reviewedAt: o.reviewed_at,
    reviewedBy: o.reviewed_by,
    createdAt: o.created_at,
    updatedAt: o.updated_at,
    categories: categoryNames(o),
    financingTypes: (o.office_financing_types ?? [])
      .map((x) => x.financing_types?.name_ar)
      .filter(Boolean) as string[],
    leadsCount: tallies.get(id) ?? 0,
    uploadedDocumentKeys: Array.from(keys),
  };
}

export async function fetchLeadsForOffice(
  sb: SupabaseClient,
  officeId: string,
  limit = 50,
): Promise<OfficeLeadRow[]> {
  const { data, error } = await sb
    .from("leads")
    .select("id, office_name, city, contact_type, source, created_at, user_id")
    .eq("office_id", officeId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map((raw) => {
    const r = raw as {
      id: string;
      office_name: string;
      city: string | null;
      contact_type: string;
      source: string;
      created_at: string;
      user_id: string | null;
    };
    return {
      id: r.id,
      officeName: r.office_name,
      city: r.city,
      contactType: r.contact_type,
      source: r.source,
      createdAt: r.created_at,
      userId: r.user_id,
    };
  });
}

export async function fetchOfficeActivityLogs(
  sb: SupabaseClient,
  officeId: string,
  limit = 80,
): Promise<ActivityLogRow[]> {
  const { data, error } = await sb
    .from("activity_logs")
    .select("*")
    .eq("entity_type", "office")
    .eq("entity_id", officeId)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []) as ActivityLogRow[];
}

async function mutateAndLog(
  sb: SupabaseClient,
  officeId: string,
  officeName: string,
  actorId: string,
  action: string,
  patch: Record<string, unknown>,
): Promise<void> {
  const { error } = await sb
    .from("offices")
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq("id", officeId);
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: actorId,
    action,
    entity_type: "office",
    entity_id: officeId,
    entity_name: officeName,
    metadata: patch,
  });
}

export async function approveOffice(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string; visibilityPublished?: boolean },
): Promise<void> {
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "اعتماد مكتب", {
    moderation_status: "approved",
    visibility_published: params.visibilityPublished ?? true,
    reviewed_at: new Date().toISOString(),
    reviewed_by: params.actorId,
    rejection_reason: null,
  });
}

export async function rejectOffice(
  sb: SupabaseClient,
  params: {
    officeId: string;
    officeName: string;
    actorId: string;
    reason: string;
    ownerMessage?: string;
  },
): Promise<void> {
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "رفض مكتب", {
    moderation_status: "rejected",
    visibility_published: false,
    reviewed_at: new Date().toISOString(),
    reviewed_by: params.actorId,
    rejection_reason: params.reason,
    review_notes_owner: params.ownerMessage ?? params.reason,
  });
}

/** Request changes → back to revision state for owner workflow */
export async function requestOfficeChanges(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string; message: string },
): Promise<void> {
  await mutateAndLog(
    sb,
    params.officeId,
    params.officeName,
    params.actorId,
    "طلب تعديلات على مكتب",
    {
      moderation_status: "submitted",
      visibility_published: false,
      review_notes_owner: params.message,
      reviewed_by: params.actorId,
      reviewed_at: new Date().toISOString(),
    },
  );
}

export async function suspendOffice(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string },
): Promise<void> {
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "تعليق مكتب", {
    moderation_status: "suspended",
    visibility_published: false,
    reviewed_at: new Date().toISOString(),
    reviewed_by: params.actorId,
  });
}

export async function deleteOffice(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string },
): Promise<void> {
  const { error } = await sb.from("offices").delete().eq("id", params.officeId);
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: params.actorId,
    action: "حذف مكتب",
    entity_type: "office",
    entity_id: params.officeId,
    entity_name: params.officeName,
    metadata: {},
  });
}

export async function toggleOfficeVisibility(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string; published: boolean },
): Promise<void> {
  await mutateAndLog(
    sb,
    params.officeId,
    params.officeName,
    params.actorId,
    params.published ? "نشر في السوق" : "إخفاء عن السوق",
    {
      visibility_published: params.published,
    },
  );
}

export async function updateOfficePriority(
  sb: SupabaseClient,
  params: { officeId: string; officeName: string; actorId: string; priority: number },
): Promise<void> {
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "تحديث أولوية مكتب", {
    priority: params.priority,
  });
}

/** Admin-created draft office (needs owner reassignment via Supabase dashboard or future flow) */
export async function insertOfficeDraft(
  sb: SupabaseClient,
  params: {
    actorId: string;
    ownerId: string;
    name: string;
    whatsapp: string;
    phone?: string;
    cityId?: string | null;
    citySnapshot?: string;
    description?: string;
  },
): Promise<string> {
  const slug = `${params.name.toLowerCase().replace(/\s+/g, "-")}-${crypto.randomUUID().slice(0, 8)}`;
  const { data, error } = await sb
    .from("offices")
    .insert({
      owner_id: params.ownerId,
      name: params.name,
      slug,
      whatsapp: params.whatsapp,
      phone: params.phone ?? null,
      city_id: params.cityId ?? null,
      city_name_snapshot: params.citySnapshot ?? null,
      description: params.description ?? null,
      moderation_status: "draft",
      visibility_published: false,
    })
    .select("id")
    .single();
  if (error) throw error;
  const id = (data as { id: string }).id;
  await insertActivityLog(sb, {
    actor_id: params.actorId,
    action: "إنشاء مكتب",
    entity_type: "office",
    entity_id: id,
    entity_name: params.name,
    metadata: {},
  });
  return id;
}

export async function updateOfficeDisplayProperties(
  sb: SupabaseClient,
  params: {
    officeId: string;
    officeName: string;
    actorId: string;
    isFeatured: boolean;
    displayProperties: string[];
  },
): Promise<void> {
  const cleaned = params.displayProperties.map((s) => s.trim()).filter(Boolean);
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "تحديث خصائص عرض المكتب", {
    is_featured: params.isFeatured,
    display_properties: cleaned,
  });
}

export async function patchOfficeFields(
  sb: SupabaseClient,
  params: {
    officeId: string;
    officeName: string;
    actorId: string;
    fields: Partial<{
      name: string;
      whatsapp: string;
      phone: string | null;
      description: string | null;
      is_fast_execution: boolean;
      rating: number;
      logo_url: string | null;
      cover_image_url: string | null;
      review_notes_admin: string | null;
    }>;
  },
): Promise<void> {
  await mutateAndLog(sb, params.officeId, params.officeName, params.actorId, "تعديل بيانات مكتب", {
    ...params.fields,
  });
}

export async function registerOfficeDocumentMeta(
  sb: SupabaseClient,
  params: {
    officeId: string;
    officeName: string;
    actorId: string;
    storagePath: string;
    fileName: string;
    mimeType: string;
    bytes: number;
  },
): Promise<void> {
  const documentKey = `doc_${crypto.randomUUID()}`;
  const { error } = await sb.from("office_documents").insert({
    office_id: params.officeId,
    document_key: documentKey,
    storage_path: params.storagePath,
    file_name: params.fileName,
    mime_type: params.mimeType,
    file_size: params.bytes,
  });
  if (error) throw error;
  await insertActivityLog(sb, {
    actor_id: params.actorId,
    action: "رفع مستند مكتب",
    entity_type: "office_document",
    entity_id: params.officeId,
    entity_name: params.officeName,
    metadata: { file: params.fileName },
  });
}
