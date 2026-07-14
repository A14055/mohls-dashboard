-- Legal copy for mobile (privacy + terms). Edited from admin settings UI.
-- Readable by anon/authenticated via app_settings_anon_public_read (027).

SET search_path = public;

INSERT INTO public.app_settings (key, value, updated_at) VALUES
  (
    'app.legal',
    jsonb_build_object(
      'privacy_policy', jsonb_build_object(
        'body_ar',
        'نلتزم بحماية بياناتك وفق الأنظمة المعمول بها. لا نبيع بياناتك لأطراف ثالثة. '
        'يُنصح بمراجعة مكاتب التمويل مباشرة لشروط الخصوصية الخاصة بكل جهة.',
        'file_path', null,
        'public_url', null
      ),
      'terms_and_conditions', jsonb_build_object(
        'body_ar',
        'باستخدام التطبيق فإنك توافق على أن المعلومات معروضة كمرجع فقط وأن أي عقد '
        'أو التزام مالي يكون بينك وبين الجهة الممولة دون مسؤولية مهلة لينك عن نتائج الموافقات.',
        'file_path', null,
        'public_url', null
      )
    ),
    now()
  )
ON CONFLICT (key) DO NOTHING;
