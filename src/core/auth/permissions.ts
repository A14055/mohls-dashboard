import type { Admin, AdminRole } from "@/core/types";

/** Bootstrap super-admin — must never be removed or disabled from the dashboard. */
export const PROTECTED_BOOTSTRAP_ADMIN_EMAIL = "admin@mohlalink.com";

export function normalizeAdminEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isProtectedBootstrapAdmin(email: string): boolean {
  return normalizeAdminEmail(email) === PROTECTED_BOOTSTRAP_ADMIN_EMAIL;
}

export function canApproveOffices(role: AdminRole): boolean {
  return role === "super_admin" || role === "moderator";
}

export function canMutateOffices(role: AdminRole): boolean {
  return role === "super_admin" || role === "moderator";
}

export function canManageUsers(role: AdminRole): boolean {
  return role === "super_admin" || role === "moderator";
}

export function canExportLeads(role: AdminRole): boolean {
  return role === "super_admin" || role === "moderator";
}

export function canManageAdmins(role: AdminRole): boolean {
  return role === "super_admin";
}

export function canEditAppSettings(role: AdminRole): boolean {
  return role === "super_admin";
}

/** Whether the actor may disable/delete another admin row (not self, not bootstrap admin). */
export function canModifyAdminTarget(
  actorRole: AdminRole,
  target: Pick<Admin, "id" | "email">,
  actorProfileId: string,
): boolean {
  if (!canManageAdmins(actorRole)) return false;
  if (target.id === actorProfileId) return false;
  if (isProtectedBootstrapAdmin(target.email)) return false;
  return true;
}
