-- =============================================================================
-- Muhla — مسح بيانات التجربة قبل الإنتاج
-- =============================================================================
-- يُشغَّل من: Supabase Dashboard → SQL Editor (صلاحية service role / postgres)
--
-- ⚠️  لا رجعة فيه — خذ نسخة احتياطية (Database → Backups) قبل التنفيذ.
--
-- يُبقى:
--   • public.admins + profiles المرتبطة بها (كل مديري اللوحة)
--   • public.app_settings
--   • public.banners
--   • public.cities / categories / financing_types (التصنيفات المرجعية)
--
-- يُمسح:
--   • كل المكاتب وما يتبعها (junctions, submissions, documents)
--   • leads, favorites, notifications, activity_logs
--   • profiles التطبيق (end_user + office_owner) غير الموجودين في admins
--   • auth.users المقابلين لحسابات التطبيق المحذوفة
--
-- لا يمسح ملفات Storage تلقائياً — راجع القسم في الأسفل.
-- =============================================================================

BEGIN;

-- ---------------------------------------------------------------------------
-- 0) معاينة سريعة (اختياري — علّق DELETE لاحقاً إن أردت التحقق فقط)
-- ---------------------------------------------------------------------------
-- SELECT 'profiles' AS t, count(*) FROM public.profiles
-- UNION ALL SELECT 'admins', count(*) FROM public.admins
-- UNION ALL SELECT 'offices', count(*) FROM public.offices
-- UNION ALL SELECT 'leads', count(*) FROM public.leads
-- UNION ALL SELECT 'auth.users', count(*) FROM auth.users;

-- ---------------------------------------------------------------------------
-- 1) فك مراجع خفيفة قبل حذف profiles
-- ---------------------------------------------------------------------------
UPDATE public.app_settings
SET updated_by = NULL
WHERE updated_by IS NOT NULL
  AND updated_by NOT IN (SELECT profile_id FROM public.admins);

-- بانرات مربوطة بمكتب → external (FK office_id ON DELETE SET NULL يعمل أيضاً عند حذف المكاتب)
UPDATE public.banners
SET
  office_id = NULL,
  banner_type = 'external'
WHERE office_id IS NOT NULL;

-- ---------------------------------------------------------------------------
-- 2) بيانات تشغيلية / مستخدمين
-- ---------------------------------------------------------------------------
DELETE FROM public.activity_logs;
DELETE FROM public.notifications;
DELETE FROM public.favorites;
DELETE FROM public.leads;

-- ---------------------------------------------------------------------------
-- 3) المكاتب (CASCADE: office_categories, office_financing_types,
--    office_submissions, office_documents)
-- ---------------------------------------------------------------------------
DELETE FROM public.offices;

-- ---------------------------------------------------------------------------
-- 4) ملفات التطبيق (كل profiles ليست مدير لوحة)
-- ---------------------------------------------------------------------------
DELETE FROM public.profiles
WHERE id NOT IN (SELECT profile_id FROM public.admins);

-- ---------------------------------------------------------------------------
-- 5) حسابات Supabase Auth للتطبيق فقط
-- ---------------------------------------------------------------------------
DELETE FROM auth.users
WHERE id NOT IN (SELECT profile_id FROM public.admins);

COMMIT;

-- ---------------------------------------------------------------------------
-- 6) Storage (يدوياً من Dashboard أو SQL منفصل)
-- ---------------------------------------------------------------------------
-- Buckets التي تحتوي ملفات تجربة:
--   • office-logos
--   • office-covers
--   • office-documents
--   • offices (إن وُجد)
--
-- مثال (احذر — يمسح كل الملفات في bucket):
-- DELETE FROM storage.objects WHERE bucket_id IN (
--   'office-logos', 'office-covers', 'office-documents', 'offices'
-- );
--
-- لا تمسح bucket: banners, app-legal

-- ---------------------------------------------------------------------------
-- 7) تحقق بعد التنفيذ
-- ---------------------------------------------------------------------------
-- SELECT 'profiles' AS t, count(*) FROM public.profiles
-- UNION ALL SELECT 'admins', count(*) FROM public.admins
-- UNION ALL SELECT 'offices', count(*) FROM public.offices
-- UNION ALL SELECT 'leads', count(*) FROM public.leads
-- UNION ALL SELECT 'banners', count(*) FROM public.banners
-- UNION ALL SELECT 'app_settings', count(*) FROM public.app_settings
-- UNION ALL SELECT 'auth.users', count(*) FROM auth.users;
