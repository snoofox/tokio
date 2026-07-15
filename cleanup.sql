-- Cleanup script to drop legacy billing tables

BEGIN;

DROP TABLE IF EXISTS "user_usages" CASCADE;
DROP TABLE IF EXISTS "plan_limits" CASCADE;
DROP TABLE IF EXISTS "user_plans" CASCADE;
DROP TABLE IF EXISTS "plans" CASCADE;

-- Drop obsolete columns and their indexes from existing tables
ALTER TABLE "payment_histories" DROP COLUMN IF EXISTS "plan_id" CASCADE;
ALTER TABLE "features" DROP COLUMN IF EXISTS "reset_interval" CASCADE;
DROP INDEX IF EXISTS "idx_payment_histories_plan_id";

COMMIT;
