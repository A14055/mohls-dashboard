import { randomBytes } from "node:crypto";

import { createServerFn } from "@tanstack/react-start";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";

import { insertActivityLog } from "@/core/services/activity.service";
import { insertOfficeDraft } from "@/core/services/offices.service";

import { assertElevatedStaff, assertSuperAdmin } from "./dashboard-authz";
import type { AdminRole } from "@/core/types";
import { getDashboardServiceSupabase } from "./dashboard-supabase-env";

async function sleep(ms: number): Promise<void> {
  await new Promise((r) => setTimeout(r, ms));
}

function normalizeEmail(em: string): string {
  return em.trim().toLowerCase();
}

function generateTempPassword(length = 18): string {
  const alphabet = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789#%!$-_";
  const buf = randomBytes(length);
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += alphabet[buf[i]! % alphabet.length];
  }
  return out;
}

function optionalTempPassword(userProvided: string | undefined, used: string): string | undefined {
  const t = userProvided?.trim();
  if (t && t.length >= 8) return undefined;
  return used;
}

function looksDuplicateAuth(err: { message?: string; code?: string } | null): boolean {
  if (!err) return false;
  const m = `${err.message ?? ""} ${err.code ?? ""}`.toLowerCase();
  return (
    m.includes("already") ||
    m.includes("registered") ||
    m.includes("exists") ||
    m.includes("duplicate") ||
    m.includes("user_already")
  );
}

async function profileIdForEmail(sb: SupabaseClient, email: string): Promise<string | null> {
  const raw = email.trim();
  const lc = raw.toLowerCase();
  for (const em of [...new Set([raw, lc])]) {
    const { data } = await sb.from("profiles").select("id").eq("email", em).maybeSingle();
    const id = (data as { id?: string } | null)?.id;
    if (id) return id;
  }
  return null;
}

async function finalizeProfile(
  sb: SupabaseClient,
  userId: string,
  params: {
    displayName: string;
    phone: string | null;
    role: "end_user" | "office_owner";
    emailFallback: string;
  },
): Promise<void> {
  const { error } = await sb
    .from("profiles")
    .update({
      display_name: params.displayName,
      phone: params.phone,
      role: params.role,
      email: params.emailFallback,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);
  if (error) throw error;
}

export async function provisionAuthPerson(params: {
  sb: SupabaseClient;
  email: string;
  password: string;
  displayName: string;
  phone: string | null;
  profileRole: "end_user" | "office_owner";
  actorProfileId: string;
  auditAction: string;
}): Promise<{ userId: string; passwordUsed: string; wasExisting: boolean }> {
  const email = normalizeEmail(params.email);
  const { data: created, error: cErr } = await params.sb.auth.admin.createUser({
    email,
    password: params.password,
    email_confirm: true,
    user_metadata: { full_name: params.displayName },
  });

  if (!cErr && created?.user?.id) {
    const userId = created.user.id;
    await sleep(200);
    await finalizeProfile(params.sb, userId, {
      displayName: params.displayName,
      phone: params.phone,
      role: params.profileRole,
      emailFallback: email,
    });
    await insertActivityLog(params.sb, {
      actor_id: params.actorProfileId,
      action: params.auditAction,
      entity_type: "profile",
      entity_id: userId,
      entity_name: params.displayName,
      metadata: { email, role: params.profileRole, new_user: true },
    });
    return { userId, passwordUsed: params.password, wasExisting: false };
  }

  if (cErr && looksDuplicateAuth(cErr)) {
    const userId = await profileIdForEmail(params.sb, email);
    if (!userId) throw cErr;
    const { error: uErr } = await params.sb.auth.admin.updateUserById(userId, {
      password: params.password,
      email_confirm: true,
      user_metadata: { full_name: params.displayName },
    });
    if (uErr) throw uErr;
    await finalizeProfile(params.sb, userId, {
      displayName: params.displayName,
      phone: params.phone,
      role: params.profileRole,
      emailFallback: email,
    });
    await insertActivityLog(params.sb, {
      actor_id: params.actorProfileId,
      action: params.auditAction,
      entity_type: "profile",
      entity_id: userId,
      entity_name: params.displayName,
      metadata: { email, role: params.profileRole, existing_user_password_reset: true },
    });
    return { userId, passwordUsed: params.password, wasExisting: true };
  }

  throw cErr ?? new Error("Provision user failed.");
}

const endUserSchema = z.object({
  callerAccessToken: z.string().min(40),
  email: z.string().email(),
  password: z.string().max(128).optional(),
  displayName: z.string().min(1).max(120),
  phone: z.string().max(40).optional(),
  profileRole: z.enum(["end_user", "office_owner"]).default("end_user"),
});

const officeSchema = z.object({
  callerAccessToken: z.string().min(40),
  ownerEmail: z.string().email(),
  ownerPassword: z.string().max(128).optional(),
  ownerDisplayName: z.string().min(1).max(120),
  ownerPhone: z.string().max(40).optional(),
  officeName: z.string().min(1).max(200),
  whatsapp: z.string().min(3).max(40),
  citySnapshot: z.string().max(120).optional(),
  officePhone: z.string().max(40).optional(),
});

export const provisionDashboardEndUserFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => endUserSchema.parse(raw))
  .handler(async ({ data }) => {
    const pwdRaw = data.password?.trim();
    if (pwdRaw && pwdRaw.length < 8) {
      throw new Error("كلمة المرور يجب ألا تقل عن 8 أحرف.");
    }
    const passwordUsed = pwdRaw && pwdRaw.length >= 8 ? pwdRaw : generateTempPassword();

    const sb = getDashboardServiceSupabase();
    const { profileId } = await assertElevatedStaff(sb, data.callerAccessToken);

    const res = await provisionAuthPerson({
      sb,
      email: data.email,
      password: passwordUsed,
      displayName: data.displayName.trim(),
      phone: data.phone?.trim() ? data.phone.trim() : null,
      profileRole: data.profileRole,
      actorProfileId: profileId,
      auditAction: "إنشاء مستخدم من لوحة التحكم",
    });

    return {
      userId: res.userId,
      email: normalizeEmail(data.email),
      temporaryPassword: optionalTempPassword(data.password, passwordUsed),
      wasExisting: res.wasExisting,
    };
  });

const dashboardAdminSchema = z.object({
  callerAccessToken: z.string().min(40),
  email: z.string().email(),
  password: z.string().min(8).max(128),
  displayName: z.string().min(1).max(120),
  adminRole: z.enum(["super_admin", "moderator", "viewer"]).default("moderator"),
});

export const provisionDashboardAdminFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => dashboardAdminSchema.parse(raw))
  .handler(async ({ data }) => {
    const passwordUsed = data.password.trim();

    const sb = getDashboardServiceSupabase();
    const { profileId: actorId } = await assertSuperAdmin(sb, data.callerAccessToken);

    const res = await provisionAuthPerson({
      sb,
      email: data.email,
      password: passwordUsed,
      displayName: data.displayName.trim(),
      phone: null,
      profileRole: "end_user",
      actorProfileId: actorId,
      auditAction: "إنشاء مدير لوحة من لوحة التحكم",
    });

    const { data: existingAdmin } = await sb
      .from("admins")
      .select("profile_id")
      .eq("profile_id", res.userId)
      .maybeSingle();
    if (existingAdmin) {
      throw new Error("هذا البريد مرتبط بمدير لوحة مسبقاً.");
    }

    const { error: insErr } = await sb.from("admins").insert({
      profile_id: res.userId,
      role: data.adminRole as AdminRole,
      active: true,
      invited_at: new Date().toISOString(),
      last_active_at: null,
    });
    if (insErr) throw insErr;

    await insertActivityLog(sb, {
      actor_id: actorId,
      action: "إضافة مدير لوحة",
      entity_type: "admin",
      entity_id: res.userId,
      entity_name: data.displayName.trim(),
      metadata: { email: normalizeEmail(data.email), role: data.adminRole },
    });

    return {
      userId: res.userId,
      email: normalizeEmail(data.email),
      wasExisting: res.wasExisting,
    };
  });

export const provisionOfficeOwnerAndDraftFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => officeSchema.parse(raw))
  .handler(async ({ data }) => {
    const pwdRaw = data.ownerPassword?.trim();
    if (pwdRaw && pwdRaw.length < 8) {
      throw new Error("كلمة المرور يجب ألا تقل عن 8 أحرف.");
    }
    const passwordUsed = pwdRaw && pwdRaw.length >= 8 ? pwdRaw : generateTempPassword();

    const sb = getDashboardServiceSupabase();
    const { profileId } = await assertElevatedStaff(sb, data.callerAccessToken);

    const owner = await provisionAuthPerson({
      sb,
      email: data.ownerEmail,
      password: passwordUsed,
      displayName: data.ownerDisplayName.trim(),
      phone: data.ownerPhone?.trim() ? data.ownerPhone.trim() : null,
      profileRole: "office_owner",
      actorProfileId: profileId,
      auditAction: "إعداد مالك مكتب + مسودة",
    });

    const officeId = await insertOfficeDraft(sb, {
      actorId: profileId,
      ownerId: owner.userId,
      name: data.officeName.trim(),
      whatsapp: data.whatsapp.trim(),
      phone: data.officePhone?.trim() ? data.officePhone.trim() : undefined,
      citySnapshot: data.citySnapshot?.trim() ? data.citySnapshot.trim() : undefined,
    });

    return {
      officeId,
      ownerId: owner.userId,
      ownerEmail: normalizeEmail(data.ownerEmail),
      temporaryPassword: optionalTempPassword(data.ownerPassword, passwordUsed),
      ownerWasExisting: owner.wasExisting,
    };
  });
