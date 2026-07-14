-- Same as mahala_app 017: gen_random_bytes / crypt require pgcrypto when 001 was not applied.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
