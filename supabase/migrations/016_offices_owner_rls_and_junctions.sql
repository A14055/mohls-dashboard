-- Align owner UPDATE + junction writes with dashboard / mahala_app 006 behavior.
-- Safe to re-run: drops named policies then recreates.

DROP POLICY IF EXISTS offices_owner_upd ON public.offices;
DROP POLICY IF EXISTS offices_owner_update_non_approved ON public.offices;
DROP POLICY IF EXISTS offices_owner_update_approved_display ON public.offices;

CREATE POLICY offices_owner_update_non_approved ON public.offices FOR UPDATE TO authenticated
  USING (
    owner_id = auth.uid()
    AND moderation_status IN ('draft', 'submitted', 'pending_review', 'rejected')
  )
  WITH CHECK (
    owner_id = auth.uid()
    AND moderation_status <> 'approved'
    AND moderation_status <> 'suspended'
  );

-- Approved offices: edit display fields, or resubmit for review (pending_review).
CREATE POLICY offices_owner_update_approved_display ON public.offices FOR UPDATE TO authenticated
  USING (owner_id = auth.uid() AND moderation_status = 'approved')
  WITH CHECK (
    owner_id = auth.uid()
    AND moderation_status IN ('approved', 'pending_review')
  );

DROP POLICY IF EXISTS office_categories_owner_all ON public.office_categories;
CREATE POLICY office_categories_owner_all ON public.office_categories FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS office_financing_types_owner_all ON public.office_financing_types;
CREATE POLICY office_financing_types_owner_all ON public.office_financing_types FOR ALL TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM public.offices o
      WHERE o.id = office_id AND o.owner_id = auth.uid()
    )
  );
