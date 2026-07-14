import { randomBytes } from "node:crypto";

import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { insertActivityLog } from "@/core/services/activity.service";

import { assertSuperAdmin } from "./dashboard-authz";
import { getDashboardServiceSupabase } from "./dashboard-supabase-env";

function generateTempPassword(length = 18): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789#%!$-_";
  const buf = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return out;
}

const resetPasswordSchema = z.object({
  callerAccessToken: z.string().min(40),
  targetProfileId: z.string().uuid(),
});

export const resetDashboardAdminPasswordFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => resetPasswordSchema.parse(raw))
  .handler(async ({ data }) => {
    const sb = getDashboardServiceSupabase();
    const { profileId: actorId } = await assertSuperAdmin(sb, data.callerAccessToken);

    const { data: membership, error: membershipErr } = await sb
      .from("admins")
      .select("profile_id")
      .eq("profile_id", data.targetProfileId)
      .maybeSingle();
    if (membershipErr) throw membershipErr;
    if (!membership) throw new Error("المدير غير موجود.");

    const { data: prof, error: profileErr } = await sb
      .from("profiles")
      .select("display_name, email")
      .eq("id", data.targetProfileId)
      .maybeSingle();
    if (profileErr) throw profileErr;

    const email = (prof as { email?: string } | null)?.email ?? "";
    const displayName =
      (prof as { display_name?: string } | null)?.display_name ?? email ?? data.targetProfileId;

    const newPassword = generateTempPassword();
    const { error: updateErr } = await sb.auth.admin.updateUserById(data.targetProfileId, {
      password: newPassword,
    });
    if (updateErr) throw updateErr;

    await insertActivityLog(sb, {
      actor_id: actorId,
      action: "إعادة تعيين كلمة مرور مدير",
      entity_type: "admin",
      entity_id: data.targetProfileId,
      entity_name: displayName,
      metadata: { email },
    });

    return { password: newPassword, email, name: displayName };
  });
