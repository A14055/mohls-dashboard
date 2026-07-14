-- Why: The current SELECT policy on `public.leads` (set in
-- 018_rls_anonymous_hardening.sql) lets a row through only when the caller
-- is the lead's `user_id` (the end user who tapped contact) or an admin.
-- It has NO branch for office owners, so an authenticated office owner
-- querying `leads WHERE office_id = ?` for their own office gets 0 rows
-- even though the records exist (the admin dashboard sees them fine).
--
-- Fix: republish the policy with a third branch — the caller owns the
-- office the lead points to (offices.owner_id = auth.uid()). Matches the
-- pattern already used by offices_owner_select, office_documents owner
-- policies, etc.
--
-- Writes are unaffected: leads_insert_authenticated and leads_admin_all
-- (also from 018) remain as-is.

SET search_path = public;

DROP POLICY IF EXISTS leads_select_own_or_admin ON public.leads;
CREATE POLICY leads_select_own_or_admin ON public.leads
  FOR SELECT TO authenticated
  USING (
    public.is_admin(auth.uid())
    OR user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = leads.office_id
        AND o.owner_id = auth.uid()
    )
  );

-- Owners read profile display_name/phone via PostgREST embed
-- (`profiles(display_name, phone)`). The existing profiles_select_self
-- policy (001) only lets a user read their own profile, which means the
-- embedded join silently returns nulls for the lead's customer profile.
-- Allow office owners to read the profile of any lead they're entitled to
-- see. This is symmetric with the leads SELECT branch above.
DROP POLICY IF EXISTS profiles_select_owner_of_lead ON public.profiles;
CREATE POLICY profiles_select_owner_of_lead ON public.profiles
  FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.leads l
      JOIN public.offices o ON o.id = l.office_id
      WHERE l.user_id = profiles.id
        AND o.owner_id = auth.uid()
    )
  );
