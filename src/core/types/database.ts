/** Supabase Postgres row shapes — extend as codegen grows */

export type OfficeModerationStatus =
  | "draft"
  | "submitted"
  | "pending_review"
  | "approved"
  | "rejected"
  | "suspended";

export interface ProfileRow {
  id: string;
  email: string | null;
  display_name: string | null;
  phone: string | null;
  avatar_url: string | null;
  role: "end_user" | "office_owner";
  status: string;
  created_at: string;
}

export type DashboardAdminRole = "super_admin" | "moderator" | "viewer";

export interface AdminRow {
  profile_id: string;
  role: DashboardAdminRole;
  active: boolean;
  last_active_at: string | null;
  created_at: string;
}

export interface CityRow {
  id: string;
  name_ar: string;
  name_en?: string | null;
}

export interface OfficeRow {
  id: string;
  owner_id: string;
  name: string;
  slug: string | null;
  phone: string | null;
  whatsapp: string | null;
  city_id: string | null;
  city_name_snapshot: string | null;
  description: string | null;
  logo_url: string | null;
  tags: string[];
  moderation_status: OfficeModerationStatus;
  visibility_published: boolean;
  priority: number;
  rating: string | number | null;
  is_fast_execution: boolean;
  review_notes_owner: string | null;
  review_notes_admin: string | null;
  rejection_reason: string | null;
  submitted_at: string | null;
  reviewed_at: string | null;
  reviewed_by: string | null;
  created_at: string;
  updated_at: string;
  gallery_image_urls?: string[] | null;
  work_hours_text?: string | null;
  financing_conditions_text?: string | null;
  cover_image_url?: string | null;
  is_featured?: boolean;
  display_properties?: string[];
}

/** Join shape from nested select — optional */
export type OfficeRowWithCity = OfficeRow & {
  cities?: CityRow | null;
};

export interface LeadRow {
  id: string;
  user_id: string | null;
  office_id: string;
  office_name: string;
  city: string | null;
  contact_type: "whatsapp" | "phone";
  source: string;
  created_at: string;
}

export interface ActivityLogRow {
  id: string;
  actor_id: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  metadata: Record<string, unknown>;
  ip_address: string | null;
  created_at: string;
}

/** Minimal typed client generic — widen with codegen later */
export type Database = {
  public: {
    Tables: Record<
      string,
      {
        Row: Record<string, unknown>;
        Insert: Record<string, unknown>;
        Update: Record<string, unknown>;
      }
    >;
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
