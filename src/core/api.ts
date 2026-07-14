import type { ActivityLog, Admin, AppUser, KPI, Lead, Office } from "@/core/types";

import { fetchActivityMapped } from "@/core/services/activity.service";
import { fetchAdminDirectory } from "@/core/services/admins.service";
import {
  fetchApprovalActivityTrend,
  fetchLeadTrend,
  fetchOfficesGrowth,
  fetchTopOfficeLeads,
} from "@/core/services/dashboard.service";
import { fetchDashboardKpiFn, fetchDashboardUsersFn } from "@/rpc/dashboard-admin-metrics.server";
import { fetchLeadsMapped } from "@/core/services/leads.service";
import {
  fetchOfficeAdminDetail,
  fetchOfficeById,
  fetchOfficesAdmin,
  fetchPendingApprovalOffices,
} from "@/core/services/offices.service";
import { fetchBannersAdmin } from "@/core/services/banners.service";
import {
  fetchCategoriesAdmin,
  fetchCitiesAdmin,
  fetchFinancingTypesAdmin,
} from "@/core/services/catalog.service";
import { fetchCatalogUsageMaps } from "@/core/services/catalog-usage.service";

import { getSupabase } from "@/lib/supabase";

function sb() {
  return getSupabase();
}

async function requireAccessToken(): Promise<string> {
  const { data, error } = await sb().auth.getSession();
  if (error) throw error;
  const token = data.session?.access_token;
  if (!token || token.length < 40) {
    throw new Error("يجب تسجيل الدخول.");
  }
  return token;
}

export async function fetchKpi(): Promise<KPI> {
  const token = await requireAccessToken();
  return fetchDashboardKpiFn({ data: { callerAccessToken: token } });
}

export const api = {
  kpi: fetchKpi,
  trend: () => fetchLeadTrend(sb()),
  officesGrowthTrend: () => fetchOfficesGrowth(sb()),
  moderationTrend: () => fetchApprovalActivityTrend(sb()),
  topOffices: () => fetchTopOfficeLeads(sb()),
  users: async () => {
    const token = await requireAccessToken();
    return fetchDashboardUsersFn({ data: { callerAccessToken: token } });
  },
  offices: () => fetchOfficesAdmin(sb()),
  officeAdminDetail: (id: string) => fetchOfficeAdminDetail(sb(), id),
  pendingOffices: () => fetchPendingApprovalOffices(sb()),
  office: (id: string) => fetchOfficeById(sb(), id),
  leads: () => fetchLeadsMapped(sb()),
  activity: () => fetchActivityMapped(sb()),
  admins: () => fetchAdminDirectory(sb()),
  banners: () => fetchBannersAdmin(sb()),
  catalogCategories: () => fetchCategoriesAdmin(sb()),
  catalogCities: () => fetchCitiesAdmin(sb()),
  catalogFinancingTypes: () => fetchFinancingTypesAdmin(sb()),
  catalogUsage: () => fetchCatalogUsageMaps(sb()),
};

export type DashboardExports = typeof api;

// Named exports used by granular hooks / callers
export async function fetchKpiDirect(): Promise<KPI> {
  return fetchKpi();
}

export async function fetchOfficesDirect(): Promise<Office[]> {
  return fetchOfficesAdmin(sb());
}

export async function fetchPendingOfficesDirect(): Promise<Office[]> {
  return fetchPendingApprovalOffices(sb());
}

export async function fetchLeadsDirect(): Promise<Lead[]> {
  return fetchLeadsMapped(sb());
}

export async function fetchActivityDirect(): Promise<ActivityLog[]> {
  return fetchActivityMapped(sb());
}

export async function fetchUsersDirect(): Promise<AppUser[]> {
  const token = await requireAccessToken();
  return fetchDashboardUsersFn({ data: { callerAccessToken: token } });
}

export async function fetchAdminsDirect(): Promise<Admin[]> {
  return fetchAdminDirectory(sb());
}
