import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import {
  assertDashboardPasswordResetRedirect,
  dashboardPasswordResetRedirectUrl,
} from "@/core/auth/dashboard-auth-urls";
import { getDashboardServiceSupabase } from "./dashboard-supabase-env";

const schema = z.object({
  email: z.string().email(),
  requestOrigin: z.string().url().optional(),
});

/**
 * يطلب بريد استعادة كلمة المرور مع redirect_to صريح للوحة (service_role + redirectTo).
 */
export const requestDashboardPasswordResetFn = createServerFn({ method: "POST" })
  .inputValidator((raw: unknown) => schema.parse(raw))
  .handler(async ({ data }) => {
    const redirectTo = assertDashboardPasswordResetRedirect(
      dashboardPasswordResetRedirectUrl(data.requestOrigin),
    );

    const sb = getDashboardServiceSupabase();
    const { error } = await sb.auth.resetPasswordForEmail(data.email.trim(), {
      redirectTo,
    });

    if (error) {
      throw new Error(error.message);
    }

    return { redirectTo };
  });
