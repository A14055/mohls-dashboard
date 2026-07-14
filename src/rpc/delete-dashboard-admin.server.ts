import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { insertActivityLog } from "@/core/services/activity.service";
import { isProtectedBootstrapAdmin } from "@/core/auth/permissions";
import type { AdminRole } from "@/core/types";

import { assertSuperAdmin } from "./dashboard-authz";
import { getDashboardServiceSupabase } from "./dashboard-supabase-env";

const deleteAdminSchema = z.object({
  callerAccessToken: z.string().min(40),
  targetProfileId: z.string().uuid(),
});

export const deleteDashboardAdminFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => deleteAdminSchema.parse(raw))
  .handler(async ({ data }) => {
    const sb = getDashboardServiceSupabase();
    const { profileId: actorId } = await assertSuperAdmin(sb, data.callerAccessToken);

    if (data.targetProfileId === actorId) {
      throw new Error("لا يمكنك حذف حسابك الحالي.");
    }

    const { data: target, error: fetchErr } = await sb
      .from("admins")
      .select("role, profile_id")
      .eq("profile_id", data.targetProfileId)
      .maybeSingle();
    if (fetchErr) throw fetchErr;
    if (!target) throw new Error("المدير غير موجود.");

    const targetRole = (target as { role: AdminRole }).role;

    const { data: prof } = await sb
      .from("profiles")
      .select("display_name, email")
      .eq("id", data.targetProfileId)
      .maybeSingle();
    const email = (prof as { display_name?: string; email?: string } | null)?.email ?? "";
    if (isProtectedBootstrapAdmin(email)) {
      throw new Error("لا يمكن حذف مدير النظام الأساسي.");
    }

    const label =
      (prof as { display_name?: string; email?: string } | null)?.display_name ??
      (email || data.targetProfileId);

    const { error: delErr } = await sb
      .from("admins")
      .delete()
      .eq("profile_id", data.targetProfileId);
    if (delErr) throw delErr;

    await insertActivityLog(sb, {
      actor_id: actorId,
      action: "حذف مدير لوحة",
      entity_type: "admin",
      entity_id: data.targetProfileId,
      entity_name: label,
      metadata: { role: targetRole },
    });

    return { ok: true as const };
  });
