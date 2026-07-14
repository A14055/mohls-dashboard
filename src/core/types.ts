import type { OfficeModerationStatus } from "./types/database";

export type ID = string;

export type UserStatus = "active" | "blocked";
export interface AppUser {
  id: ID;
  /** From profiles.email when present */
  email?: string;
  name: string;
  phone: string;
  visits: number;
  createdAt: string;
  status: UserStatus;
  city: string;
  /** From profiles.role — used to hide destructive actions for office owners in admin UI. */
  profileRole?: "end_user" | "office_owner";
  /** Set when row loaded via admin service-role (matches GoTrue anonymous users). */
  isAnonymous?: boolean;
}

export type OfficeStatus =
  | "draft"
  | "submitted"
  | "pending_review"
  | "approved"
  | "rejected"
  | "suspended"
  /** @deprecated legacy demo — map to submission notes */
  | "changes_requested"
  /** @deprecated use pending_review */
  | "in_review";

export interface Office {
  id: ID;
  name: string;
  logo?: string;
  /** Cover image URL when present in DB (public URL). */
  coverUrl?: string;
  whatsapp: string;
  phone?: string;
  city: string;
  /** Category names (Arabic) for admin filters & badges. */
  categories?: string[];
  /** Financing type names (Arabic) from junction — for admin filters. */
  financingTypes?: string[];
  /** Owner profile (joined) for admin search — from `profiles` via `owner_id`. */
  ownerEmail?: string | null;
  ownerDisplayName?: string | null;
  ownerPhone?: string | null;
  /** Distinct document_key values uploaded for this office. */
  documentKeysUploaded?: string[];
  updatedAt?: string;
  serviceType: string;
  description: string;
  speed: "fast" | "medium" | "slow";
  financing: boolean;
  status: OfficeStatus;
  leadsCount: number;
  rating: number;
  priority: number;
  createdAt: string;
  documents?: { name: string; url: string; type: string }[];
  reviewNotes?: string;
  visibilityPublished?: boolean;
}

/** Full office row + relations for admin detail workspace. */
export interface OfficeAdminDetail {
  id: ID;
  ownerId: ID;
  owner: {
    id: ID;
    email: string | null;
    displayName: string | null;
    phone: string | null;
  };
  name: string;
  slug: string | null;
  phone: string | null;
  whatsapp: string | null;
  cityId: string | null;
  cityNameAr: string | null;
  cityNameSnapshot: string | null;
  description: string | null;
  workHoursText: string | null;
  financingConditionsText: string | null;
  /** Shown to clients in mobile as owner-facing notes (DB: review_notes_owner). */
  clientFacingNotes: string | null;
  reviewNotesAdmin: string | null;
  rejectionReason: string | null;
  logoUrl: string | null;
  coverImageUrl: string | null;
  galleryImageUrls: string[];
  tags: string[];
  moderationStatus: OfficeModerationStatus;
  visibilityPublished: boolean;
  priority: number;
  rating: number;
  isFastExecution: boolean;
  isFeatured: boolean;
  displayProperties: string[];
  submittedAt: string | null;
  reviewedAt: string | null;
  reviewedBy: string | null;
  createdAt: string;
  updatedAt: string;
  categories: string[];
  financingTypes: string[];
  leadsCount: number;
  uploadedDocumentKeys: string[];
}

export interface OfficeDocumentItem {
  id: string;
  name: string;
  url: string;
  type: "pdf" | "image" | "file";
  storagePath?: string;
  documentKey: string;
  uploadedAt: string;
  reviewStatus: string | null;
  mimeType: string | null;
}

export interface OfficeLeadRow {
  id: string;
  officeName: string;
  city: string | null;
  contactType: string;
  source: string;
  createdAt: string;
  userId: string | null;
}

export interface Lead {
  id: ID;
  /** @deprecated Prefer `userDisplay` + `userSearchText` for UI; kept for CSV / legacy filters. */
  userName: string;
  /** @deprecated Prefer `userDisplay.secondary`; second line in exports. */
  userPhone: string;
  /** Linked profile id when present (not shown as a label in the UI). */
  userId: string | null;
  /** Resolved identity for the leads table (name / phone / email / guest). */
  userDisplay: {
    primary: string;
    secondary: string | null;
    initials: string;
    isGuest: boolean;
  };
  /** Lowercased blob for search — includes real fields + id for support paste. */
  userSearchText: string;
  officeId: ID;
  officeName: string;
  city: string;
  serviceType: string;
  /** Raw DB `contact_type` for filters (whatsapp | phone). */
  contactTypeRaw: "whatsapp" | "phone" | null;
  source: "app" | "web" | "referral";
  createdAt: string;
}

export interface ActivityLog {
  id: ID;
  admin: string;
  action: string;
  entity: string;
  entityName: string;
  time: string;
  ip: string;
  notes?: string;
}

export type AdminRole = "super_admin" | "moderator" | "viewer";
export interface Admin {
  id: ID;
  name: string;
  email: string;
  role: AdminRole;
  lastActive: string;
  status: "active" | "invited" | "disabled";
}

export interface KPI {
  totalUsers: number;
  totalOffices: number;
  totalLeads: number;
  whatsappLeads: number;
  phoneLeads: number;
  todayLeads: number;
  pendingApprovals: number;
  topOffice: { name: string; leads: number };
  /** Office rows with `moderation_status = draft`. */
  officesDraft: number;
  officesSubmitted: number;
  officesPendingReview: number;
  officesApproved: number;
  officesRejected: number;
  officesSuspended: number;
  /** `visibility_published = true` (any moderation state). */
  officesPublishedFlag: number;
  /** `visibility_published = false`. */
  officesUnpublishedFlag: number;
  /** Same rule as mobile home feed: approved + published. */
  officesLiveOnMobile: number;
  activeBanners: number;
  leadsThisWeek: number;
  leadsThisMonth: number;
}
