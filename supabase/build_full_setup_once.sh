#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
exec > full_setup_once.sql
printf '%s\n' \
  "-- =============================================================================" \
  "-- AUTO-GENERATED — لا تُعدَّل يدوياً؛ شغّل: bash build_full_setup_once.sh" \
  "-- ادمن تجريبي: admin@muhla.local / MuhlaDash#2026!" \
  "-- يتخطى migrations/002_storage.sql (مجرد تعليقات)." \
  "-- =============================================================================" \
  ""

printf '%s\n\n' "-- === migrations/001_initial_schema.sql ==="
cat migrations/001_initial_schema.sql

printf '\n%s\n\n' "-- === migrations/003_activity_logs_actor_guard.sql ==="
cat migrations/003_activity_logs_actor_guard.sql

printf '\n%s\n\n' "-- === migrations/004_storage_office_buckets.sql ==="
cat migrations/004_storage_office_buckets.sql

printf '\n%s\n\n' "-- === migrations/007_cities_slug.sql ==="
cat migrations/007_cities_slug.sql

printf '\n%s\n\n' "-- === migrations/008_admins_select_own_row.sql ==="
cat migrations/008_admins_select_own_row.sql

printf '\n%s\n\n' "-- === migrations/009_public_api_grants.sql ==="
cat migrations/009_public_api_grants.sql

printf '\n%s\n\n' "-- === migrations/010_admins_rls_no_recursion.sql ==="
cat migrations/010_admins_rls_no_recursion.sql

printf '\n%s\n\n' "-- === migrations/011_admins_rest_grants.sql ==="
cat migrations/011_admins_rest_grants.sql

printf '\n%s\n\n' "-- === migrations/012_admin_helpers_volatile.sql ==="
cat migrations/012_admin_helpers_volatile.sql

printf '\n%s\n\n' "-- === mahala_app migrations/005_mobile_banners_and_office_media.sql ==="
cat ../../mahala_app/supabase/migrations/005_mobile_banners_and_office_media.sql

printf '\n%s\n\n' "-- === mahala_app migrations/006_storage_buckets_owner_rls.sql ==="
cat ../../mahala_app/supabase/migrations/006_storage_buckets_owner_rls.sql

printf '\n%s\n\n' "-- === migrations/013_reapply_rest_grants.sql ==="
cat migrations/013_reapply_rest_grants.sql

printf '\n%s\n\n' "-- === seed_data_only_fragment.sql ==="
cat seed_data_only_fragment.sql

echo >&2 "Wrote $(wc -l < full_setup_once.sql) lines to full_setup_once.sql"
