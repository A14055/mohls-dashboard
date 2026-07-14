-- Why: DB-only end-user accounts (introduced in 022_db_only_auth.sql) do NOT hold a
-- Supabase JWT. The client therefore reaches PostgREST as the `anon` role.
-- Existing public-read policies (001_initial_schema.sql) target `TO authenticated`
-- only, so anon SELECTs return zero rows on offices, cities, categories,
-- financing_types and their junctions even though the data is published.
--
-- Fix: republish the directory read policies for `anon, authenticated`. Mutations
-- remain admin/owner-only via the hardened policies in 018_rls_anonymous_hardening.sql.

SET search_path = public;

-- ---------------------------------------------------------------------------
-- Cities
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS cities_public_read ON public.cities;
CREATE POLICY cities_public_read ON public.cities
  FOR SELECT TO anon, authenticated
  USING (true);

-- ---------------------------------------------------------------------------
-- Categories
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS categories_public_read ON public.categories;
CREATE POLICY categories_public_read ON public.categories
  FOR SELECT TO anon, authenticated
  USING (true);

-- ---------------------------------------------------------------------------
-- Financing types
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS financing_public_read ON public.financing_types;
CREATE POLICY financing_public_read ON public.financing_types
  FOR SELECT TO anon, authenticated
  USING (true);

-- ---------------------------------------------------------------------------
-- Offices: approved + published only (matches 001 offices_public_browse)
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS offices_public_browse ON public.offices;
CREATE POLICY offices_public_browse ON public.offices
  FOR SELECT TO anon, authenticated
  USING (
    moderation_status = 'approved'
    AND visibility_published = true
  );

-- ---------------------------------------------------------------------------
-- Office ↔ category junction: visible when parent office is published OR owned by caller.
-- Caller's owner_id check still works for authenticated owners; anon falls through
-- to the published-only branch.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS ofc_public_read ON public.office_categories;
CREATE POLICY ofc_public_read ON public.office_categories
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id
        AND (
          (o.moderation_status = 'approved' AND o.visibility_published = true)
          OR o.owner_id = auth.uid()
        )
    )
  );

-- ---------------------------------------------------------------------------
-- Office ↔ financing_type junction: same visibility rule.
-- ---------------------------------------------------------------------------
DROP POLICY IF EXISTS oft_public_read ON public.office_financing_types;
CREATE POLICY oft_public_read ON public.office_financing_types
  FOR SELECT TO anon, authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id
        AND (
          (o.moderation_status = 'approved' AND o.visibility_published = true)
          OR o.owner_id = auth.uid()
        )
    )
  );

-- ---------------------------------------------------------------------------
-- PostgREST table-level GRANTs: RLS gates rows, but the role still needs SELECT on
-- the table itself. Hosted Supabase usually grants this via 009_public_api_grants,
-- but assert it here so the migration is self-contained.
-- ---------------------------------------------------------------------------
GRANT SELECT ON public.cities TO anon;
GRANT SELECT ON public.categories TO anon;
GRANT SELECT ON public.financing_types TO anon;
GRANT SELECT ON public.offices TO anon;
GRANT SELECT ON public.office_categories TO anon;
GRANT SELECT ON public.office_financing_types TO anon;
