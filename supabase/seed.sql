-- =============================================================================
-- Muhla — reference data seed (PostgreSQL / Supabase)
-- =============================================================================
-- نسخة لمرة واحدة (ميجريشن + سيد معًا): admin-hub/supabase/full_setup_once.sql
--   لإعادة توليدها: من admin-hub/supabase → bash build_full_setup_once.sh
--   (تعديل البيانات في seed_data_only_fragment.sql ثم أعد التوليد).
-- =============================================================================
-- أو تشغّل هذا الملف وحده بعد تطبيق الميجريشنات (أبسط لمشروع فاضي: full_setup_once.sql).
-- Prerequisites إن شغّلت seed.sql منفصل: 001→004، 007، و mahala_app 005 لو عايز banners في §4 بدون الشرط الزائد أدناه.
--
-- Web dashboard dev login (after DB seed + migrations):
--   npm run bootstrap:admin   → then sign in with admin@muhla.local / MuhlaDash#2026!
--   npm run verify:login      → checks password + admins RLS
-- =============================================================================

BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ---------------------------------------------------------------------------
-- City slugs (idempotent — matches migration 007)
-- ---------------------------------------------------------------------------
ALTER TABLE public.cities ADD COLUMN IF NOT EXISTS slug TEXT;

DO $$
BEGIN
  ALTER TABLE public.cities ADD CONSTRAINT cities_slug_key UNIQUE (slug);
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------------------
-- §1 Cities — Saudi Arabia (slug upsert-friendly)
-- ---------------------------------------------------------------------------
INSERT INTO public.cities (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'الرياض', 'Riyadh', 'riyadh', 0),
(gen_random_uuid(), 'جدة', 'Jeddah', 'jeddah', 0),
(gen_random_uuid(), 'مكة المكرمة', 'Makkah', 'makkah', 0),
(gen_random_uuid(), 'المدينة المنورة', 'Madinah', 'madinah', 0),
(gen_random_uuid(), 'الدمام', 'Dammam', 'dammam', 0),
(gen_random_uuid(), 'الخبر', 'Khobar', 'khobar', 0),
(gen_random_uuid(), 'الظهران', 'Dhahran', 'dhahran', 0),
(gen_random_uuid(), 'الطائف', 'Taif', 'taif', 0),
(gen_random_uuid(), 'أبها', 'Abha', 'abha', 0),
(gen_random_uuid(), 'خميس مشيط', 'Khamis Mushait', 'khamis-mushait', 0),
(gen_random_uuid(), 'تبوك', 'Tabuk', 'tabuk', 0),
(gen_random_uuid(), 'بريدة', 'Buraidah', 'buraidah', 0),
(gen_random_uuid(), 'حائل', 'Hail', 'hail', 0),
(gen_random_uuid(), 'نجران', 'Najran', 'najran', 0),
(gen_random_uuid(), 'جازان', 'Jazan', 'jazan', 0),
(gen_random_uuid(), 'ينبع', 'Yanbu', 'yanbu', 0),
(gen_random_uuid(), 'الجبيل', 'Jubail', 'jubail', 0),
(gen_random_uuid(), 'الأحساء', 'Al Ahsa', 'al-ahsa', 0),
(gen_random_uuid(), 'عرعر', 'Arar', 'arar', 0),
(gen_random_uuid(), 'سكاكا', 'Sakaka', 'sakaka', 0),
(gen_random_uuid(), 'القريات', 'Qurayyat', 'qurayyat', 0),
(gen_random_uuid(), 'الباحة', 'Al Bahah', 'al-bahah', 0),
(gen_random_uuid(), 'بيشة', 'Bisha', 'bisha', 0),
(gen_random_uuid(), 'الرس', 'Ar Rass', 'ar-rass', 0),
(gen_random_uuid(), 'عنيزة', 'Unaizah', 'unaizah', 0),
(gen_random_uuid(), 'صبيا', 'Sabya', 'sabya', 0),
(gen_random_uuid(), 'القنفذة', 'Al Qunfudhah', 'al-qunfudhah', 0),
(gen_random_uuid(), 'حفر الباطن', 'Hafar Al Batin', 'hafar-al-batin', 0),
(gen_random_uuid(), 'رابغ', 'Rabigh', 'rabigh', 0),
(gen_random_uuid(), 'شرورة', 'Sharurah', 'sharurah', 0)
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- §2 Categories
-- ---------------------------------------------------------------------------
INSERT INTO public.categories (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'تمويل سيارات', 'Car Financing', 'car-financing', 0),
(gen_random_uuid(), 'تمويل عقاري', 'Real Estate Financing', 'real-estate-financing', 0),
(gen_random_uuid(), 'تمويل شخصي', 'Personal Financing', 'personal-financing', 0),
(gen_random_uuid(), 'تمويل أعمال', 'Business Financing', 'business-financing', 0),
(gen_random_uuid(), 'تمويل بدون دفعة أولى', 'No Down Payment Financing', 'no-down-payment', 0),
(gen_random_uuid(), 'تمويل تقسيط', 'Installment Financing', 'installment-financing', 0),
(gen_random_uuid(), 'تمويل أجهزة وإلكترونيات', 'Electronics Financing', 'electronics-financing', 0),
(gen_random_uuid(), 'تمويل أثاث', 'Furniture Financing', 'furniture-financing', 0),
(gen_random_uuid(), 'تمويل دراسي', 'Educational Financing', 'educational-financing', 0),
(gen_random_uuid(), 'تمويل طبي', 'Medical Financing', 'medical-financing', 0),
(gen_random_uuid(), 'تمويل سياحي', 'Travel Financing', 'travel-financing', 0),
(gen_random_uuid(), 'تمويل مشاريع صغيرة', 'Small Business Financing', 'small-business-financing', 0),
(gen_random_uuid(), 'بطاقات ائتمانية', 'Credit Cards', 'credit-cards', 0),
(gen_random_uuid(), 'شراء الآن وادفع لاحقاً', 'Buy Now Pay Later', 'bnpl', 0),
(gen_random_uuid(), 'تمويل إسلامي', 'Islamic Financing', 'islamic-financing', 0),
(gen_random_uuid(), 'إعادة تمويل', 'Refinancing', 'refinancing', 0)
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- §3 Financing types
-- ---------------------------------------------------------------------------
INSERT INTO public.financing_types (id, name_ar, name_en, slug, sort_order)
VALUES
(gen_random_uuid(), 'بدون دفعة أولى', 'No Down Payment', 'no-down-payment', 0),
(gen_random_uuid(), 'تقسيط شهري', 'Monthly Installments', 'monthly-installments', 0),
(gen_random_uuid(), 'تقسيط مرن', 'Flexible Installments', 'flexible-installments', 0),
(gen_random_uuid(), 'شراء الآن وادفع لاحقاً', 'Buy Now Pay Later', 'bnpl', 0),
(gen_random_uuid(), 'تمويل متوافق مع الشريعة', 'Sharia Compliant Financing', 'sharia-compliant', 0),
(gen_random_uuid(), 'تمويل سريع', 'Fast Financing', 'fast-financing', 0),
(gen_random_uuid(), 'موافقة فورية', 'Instant Approval', 'instant-approval', 0),
(gen_random_uuid(), 'بدون كفيل', 'No Guarantor', 'no-guarantor', 0),
(gen_random_uuid(), 'بدون تحويل راتب', 'No Salary Transfer', 'no-salary-transfer', 0),
(gen_random_uuid(), 'تمويل طويل الأجل', 'Long Term Financing', 'long-term-financing', 0),
(gen_random_uuid(), 'تمويل قصير الأجل', 'Short Term Financing', 'short-term-financing', 0),
(gen_random_uuid(), 'تقسيط 6 أشهر', '6 Months Installments', '6-months', 0),
(gen_random_uuid(), 'تقسيط 12 شهر', '12 Months Installments', '12-months', 0),
(gen_random_uuid(), 'تقسيط 24 شهر', '24 Months Installments', '24-months', 0),
(gen_random_uuid(), 'تقسيط 36 شهر', '36 Months Installments', '36-months', 0),
(gen_random_uuid(), 'تمويل للموظفين', 'Employee Financing', 'employee-financing', 0),
(gen_random_uuid(), 'تمويل للمتقاعدين', 'Retiree Financing', 'retiree-financing', 0),
(gen_random_uuid(), 'تمويل للمقيمين', 'Expat Financing', 'expat-financing', 0),
(gen_random_uuid(), 'تمويل بدون فوائد', 'Zero Interest Financing', 'zero-interest', 0),
(gen_random_uuid(), 'تمويل إلكتروني', 'Digital Financing', 'digital-financing', 0)
ON CONFLICT (slug) DO NOTHING;

-- ---------------------------------------------------------------------------
-- §4 Banners (mahala_app migration 005 — skipped if table missing)
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.tables AS t
    WHERE t.table_schema = 'public' AND t.table_name = 'banners'
  ) THEN
    INSERT INTO public.banners (id, title_ar, subtitle_ar, image_url, link_url, sort_order, active)
    VALUES
      (
        'd4000004-0000-4000-8000-000000000401',
        'اكتشف أفضل المكاتب',
        'خدمات تأجير وتمويل متوافقة مع احتياجك',
        'https://placehold.co/1200x400/6366f1/ffffff/png?text=Muhla',
        NULL,
        1,
        true
      ),
      (
        'd4000004-0000-4000-8000-000000000402',
        'مهلة لينك',
        'نساعدك على مقارنة العروض بسهولة',
        'https://placehold.co/1200x400/10b981/ffffff/png?text=Welcome',
        NULL,
        2,
        true
      )
    ON CONFLICT (id) DO UPDATE SET
      title_ar = EXCLUDED.title_ar,
      subtitle_ar = EXCLUDED.subtitle_ar,
      image_url = EXCLUDED.image_url,
      link_url = EXCLUDED.link_url,
      sort_order = EXCLUDED.sort_order,
      active = EXCLUDED.active;
  ELSE
    RAISE NOTICE
      'Seed: skipped §4 — public.banners does not exist (apply mahala_app migration 005_mobile_banners_and_office_media.sql then re-run seed or only §4).';
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- §5 Dashboard admin — NOT in SQL. Use Terminal:
--     npm run bootstrap:admin   (requires SUPABASE_SERVICE_ROLE_JWT + VITE_SUPABASE_URL in .env.local)
-- Then verify: npm run verify:login
-- ---------------------------------------------------------------------------

-- ---------------------------------------------------------------------------
-- §6 Optional: public app-facing settings (readable per RLS policies)
-- ---------------------------------------------------------------------------
INSERT INTO public.app_settings (key, value, updated_at)
VALUES (
  'public.welcome',
  '{"title_ar":"مهلة لينك","tagline_ar":"خدمات ومكاتب في مكان واحد"}'::jsonb,
  now()
)
ON CONFLICT (key) DO NOTHING;

COMMIT;
