import { createServerFn } from "@tanstack/react-start";
import { fetchAllRows, riyadhStartOfDay, riyadhStartOfMonth } from "@/core/services/fetch-all-rows";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import type { AppUser, KPI } from "@/core/types";
import { insertActivityLog } from "@/core/services/activity.service";
import { fetchTopOfficeLeads } from "@/core/services/dashboard.service";
import { countLeadsPerUser, mapToAppUser } from "@/core/services/users.service";

import { assertAnyActiveAdmin, assertElevatedStaff } from "./dashboard-authz";
import { getDashboardServiceSupabase } from "./dashboard-supabase-env";

const tokenSchema = z.object({
  callerAccessToken: z.string().min(40),
});

const deleteAnonSchema = z.object({
  callerAccessToken: z.string().min(40),
  targetProfileId: z.string().uuid(),
});

const deleteManyAnonSchema = z.object({
  callerAccessToken: z.string().min(40),
  targetProfileIds: z.array(z.string().uuid()).min(1).max(100),
});

async function loadAdminProfileIds(sb: SupabaseClient): Promise<Set<string>> {
  const { data: adminRows, error } = await sb.from("admins").select("profile_id");
  if (error) throw error;
  return new Set((adminRows ?? []).map((r) => (r as { profile_id: string }).profile_id));
}

/** Allows anonymous JWT users or registered end_user profiles; blocks admins and office owners. */
async function assertCanDeleteDashboardUser(sb: SupabaseClient, targetProfileId: string) {
  const adminIds = await loadAdminProfileIds(sb);
  if (adminIds.has(targetProfileId)) {
    throw new Error("لا يمكن حذف حساب إداري.");
  }

  const { data: prof, error: profErr } = await sb
    .from("profiles")
    .select("role")
    .eq("id", targetProfileId)
    .maybeSingle();
  if (profErr) throw profErr;
  if (!prof) {
    throw new Error("لم يُعثر على ملف المستخدم.");
  }

  const roleRaw = (prof as { role: string | null }).role;
  if (roleRaw === "office_owner") {
    throw new Error("لا يمكن حذف مالك مكتب من قائمة المستخدمين.");
  }

  const { data: authData, error: authErr } = await sb.auth.admin.getUserById(targetProfileId);
  if (authErr) throw authErr;
  const u = authData.user;
  if (!u) {
    throw new Error("لم يُعثر على مستخدم المصادقة.");
  }

  const isAnonymousAuth = u.is_anonymous === true;
  const r = roleRaw ?? "";
  const isEndUserProfile = r === "end_user" || r === "";
  if (!isAnonymousAuth && !isEndUserProfile) {
    throw new Error("يُسمح بحذف المستخدم النهائي أو حساب الزائر فقط.");
  }

  return { authUser: u };
}

async function deleteOneDashboardUser(
  sb: SupabaseClient,
  actorProfileId: string,
  targetProfileId: string,
  batch: boolean,
) {
  const { authUser: u } = await assertCanDeleteDashboardUser(sb, targetProfileId);

  const { error: delErr } = await sb.auth.admin.deleteUser(targetProfileId);
  if (delErr) throw delErr;

  await insertActivityLog(sb, {
    actor_id: actorProfileId,
    action: "حذف مستخدم",
    entity_type: "profile",
    entity_id: targetProfileId,
    entity_name: u.email ?? u.id,
    metadata: { deleted_anonymous: u.is_anonymous === true, batch },
  });
}

/** All auth user ids that are anonymous (guest JWTs). Paginates through GoTrue admin API. */
export async function loadAnonymousAuthUserIds(sb: SupabaseClient): Promise<Set<string>> {
  const anon = new Set<string>();
  let page = 1;
  const perPage = 1000;
  for (;;) {
    const { data, error } = await sb.auth.admin.listUsers({ page, perPage });
    if (error) throw error;
    const users = data.users ?? [];
    for (const u of users) {
      if (u.is_anonymous === true) {
        anon.add(u.id);
      }
    }
    if (users.length < perPage) {
      break;
    }
    page += 1;
  }
  return anon;
}

export const fetchDashboardUsersFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => tokenSchema.parse(raw))
  .handler(async ({ data }): Promise<AppUser[]> => {
    const sb = getDashboardServiceSupabase();
    await assertAnyActiveAdmin(sb, data.callerAccessToken);

    const [adminIds, anonIds] = await Promise.all([loadAdminProfileIds(sb), loadAnonymousAuthUserIds(sb)]);

    const profiles = await fetchAllRows<Record<string, unknown>>((from, to) =>
      sb
        .from("profiles")
        .select("*")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .range(from, to),
    );

    const rows = profiles.filter((p) => !adminIds.has((p as { id: string }).id));
    const userIds = rows.map((p) => (p as { id: string }).id);

    const visitMap = await countLeadsPerUser(sb, userIds);

    return rows.map((p) => {
      const id = (p as { id: string }).id;
      return mapToAppUser(
        p as Record<string, unknown>,
        visitMap,
        anonIds.has(id) ? { isAnonymous: true } : undefined,
      );
    });
  });

export const deleteDashboardAnonymousUserFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => deleteAnonSchema.parse(raw))
  .handler(async ({ data }) => {
    const sb = getDashboardServiceSupabase();
    const { profileId } = await assertElevatedStaff(sb, data.callerAccessToken);

    await deleteOneDashboardUser(sb, profileId, data.targetProfileId, false);

    return { ok: true as const };
  });

export const deleteDashboardAnonymousUsersFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => deleteManyAnonSchema.parse(raw))
  .handler(async ({ data }) => {
    const sb = getDashboardServiceSupabase();
    const { profileId } = await assertElevatedStaff(sb, data.callerAccessToken);

    for (const targetProfileId of data.targetProfileIds) {
      await deleteOneDashboardUser(sb, profileId, targetProfileId, true);
    }

    return { ok: true as const, deleted: data.targetProfileIds.length };
  });

export const fetchDashboardKpiFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => tokenSchema.parse(raw))
  .handler(async ({ data }): Promise<KPI> => {
    const sb = getDashboardServiceSupabase();
    await assertAnyActiveAdmin(sb, data.callerAccessToken);

    const [adminIds, anonIds] = await Promise.all([loadAdminProfileIds(sb), loadAnonymousAuthUserIds(sb)]);

    const profRows = await fetchAllRows<{ id: string }>((from, to) =>
      sb.from("profiles").select("id").order("id", { ascending: true }).range(from, to),
    );

    const totalUsers = profRows.filter((r) => {
      const id = (r as { id: string }).id;
      return !adminIds.has(id) && !anonIds.has(id);
    }).length;

    const [offRes, leadsRes, waRes, phRes] = await Promise.all([
      sb.from("offices").select("id", { count: "exact", head: true }),
      sb.from("leads").select("id", { count: "exact", head: true }),
      sb.from("leads").select("id", { count: "exact", head: true }).eq("contact_type", "whatsapp"),
      sb.from("leads").select("id", { count: "exact", head: true }).eq("contact_type", "phone"),
    ]);

    if (offRes.error) throw offRes.error;
    if (leadsRes.error) throw leadsRes.error;
    if (waRes.error) throw waRes.error;
    if (phRes.error) throw phRes.error;

    const startDay = riyadhStartOfDay(0);
    const { count: todayLeadsCount, error: eToday } = await sb
      .from("leads")
      .select("id", { count: "exact", head: true })
      .gte("created_at", startDay.toISOString());
    if (eToday) throw eToday;

    const { count: pendingCountRes, error: ePending } = await sb
      .from("offices")
      .select("id", { count: "exact", head: true })
      .in("moderation_status", ["submitted", "pending_review"]);
    if (ePending) throw ePending;

    const weekStart = riyadhStartOfDay(7);
    const monthStart = riyadhStartOfMonth();

    async function countOffices(filters: Record<string, string | boolean>): Promise<number> {
      let q = sb.from("offices").select("id", { count: "exact", head: true });
      for (const [col, val] of Object.entries(filters)) {
        q = q.eq(col, val);
      }
      const { count, error: cErr } = await q;
      if (cErr) throw cErr;
      return count ?? 0;
    }

    const [
      officesDraft,
      officesSubmitted,
      officesPendingReview,
      officesApproved,
      officesRejected,
      officesSuspended,
      officesPublishedFlag,
      officesUnpublishedFlag,
      officesLiveOnMobile,
      activeBanners,
      leadsThisWeek,
      leadsThisMonth,
    ] = await Promise.all([
      countOffices({ moderation_status: "draft" }),
      countOffices({ moderation_status: "submitted" }),
      countOffices({ moderation_status: "pending_review" }),
      countOffices({ moderation_status: "approved" }),
      countOffices({ moderation_status: "rejected" }),
      countOffices({ moderation_status: "suspended" }),
      countOffices({ visibility_published: true }),
      countOffices({ visibility_published: false }),
      countOffices({ moderation_status: "approved", visibility_published: true }),
      (async () => {
        const { count, error: bErr } = await sb
          .from("banners")
          .select("id", { count: "exact", head: true })
          .eq("active", true);
        if (bErr) throw bErr;
        return count ?? 0;
      })(),
      (async () => {
        const { count, error: wErr } = await sb
          .from("leads")
          .select("id", { count: "exact", head: true })
          .gte("created_at", weekStart.toISOString());
        if (wErr) throw wErr;
        return count ?? 0;
      })(),
      (async () => {
        const { count, error: mErr } = await sb
          .from("leads")
          .select("id", { count: "exact", head: true })
          .gte("created_at", monthStart.toISOString());
        if (mErr) throw mErr;
        return count ?? 0;
      })(),
    ]);

    const top = await fetchTopOfficeLeads(sb, 1);
    const topOffice = top[0] ?? { name: "—", leads: 0 };

    return {
      totalUsers,
      totalOffices: offRes.count ?? 0,
      totalLeads: leadsRes.count ?? 0,
      whatsappLeads: waRes.count ?? 0,
      phoneLeads: phRes.count ?? 0,
      todayLeads: todayLeadsCount ?? 0,
      pendingApprovals: pendingCountRes ?? 0,
      topOffice,
      officesDraft,
      officesSubmitted,
      officesPendingReview,
      officesApproved,
      officesRejected,
      officesSuspended,
      officesPublishedFlag,
      officesUnpublishedFlag,
      officesLiveOnMobile,
      activeBanners,
      leadsThisWeek,
      leadsThisMonth,
    };
  });
