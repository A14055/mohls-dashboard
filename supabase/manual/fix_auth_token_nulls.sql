-- ---------------------------------------------------------------------------
-- Optional one-off repair (run in Supabase Dashboard → SQL → your project).
-- Symptoms: POST /auth/v1/token → 500, unexpected_failure, "Database error
-- querying schema" (underlying: NULL in token-string columns GoTrue scans).
-- Known context: github.com/supabase/auth/issues/1940
--
-- Prefer creating users via Admin API (npm run bootstrap:admin). Do not use
-- this as a substitute for migrate + bootstrap on a broken project unless
-- you have legacy rows in auth.users with NULL token columns.
-- ---------------------------------------------------------------------------

UPDATE auth.users SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change = COALESCE(email_change, '')
WHERE confirmation_token IS NULL
   OR recovery_token IS NULL
   OR email_change_token_new IS NULL
   OR email_change IS NULL;

-- Your hosted instance may also include these columns; uncomment if UPDATE
-- affected 0 rows and Auth logs still mention them:
--
-- UPDATE auth.users SET email_change_token_current = COALESCE(email_change_token_current, '')
-- WHERE email_change_token_current IS NULL;
