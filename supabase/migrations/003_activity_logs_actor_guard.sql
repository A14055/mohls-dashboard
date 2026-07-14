-- Ensure audit rows cannot spoof another administrator’s identity via RLS.

DROP POLICY IF EXISTS activity_admin_insert ON public.activity_logs;

CREATE POLICY activity_admin_insert ON public.activity_logs FOR INSERT TO authenticated
  WITH CHECK (
    public.is_admin(auth.uid())
    AND actor_id = auth.uid()
  );
