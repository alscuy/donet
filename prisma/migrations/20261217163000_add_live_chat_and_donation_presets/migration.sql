-- Bring the database in line with prisma/schema.prisma.
-- The deployed Prisma client (generated from the root schema) already references
-- these enum values / columns, but the database was never migrated, causing
-- 22P02 (invalid enum value) and P2022 (column does not exist) errors.
-- Every statement is guarded so the migration is safe to re-run.

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_enum e
    JOIN pg_type t ON t.oid = e.enumtypid
    WHERE t.typname = 'OverlayType' AND e.enumlabel = 'LIVE_CHAT'
  ) THEN
    ALTER TYPE "OverlayType" ADD VALUE 'LIVE_CHAT';
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'creator_settings' AND column_name = 'donationPresets'
  ) THEN
    ALTER TABLE "creator_settings" ADD COLUMN "donationPresets" jsonb;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'creator_settings' AND column_name = 'alertDurationRules'
  ) THEN
    ALTER TABLE "creator_settings" ADD COLUMN "alertDurationRules" jsonb;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'creator_settings' AND column_name = 'mediaMinDurationSec'
  ) THEN
    ALTER TABLE "creator_settings" ADD COLUMN "mediaMinDurationSec" integer NOT NULL DEFAULT 10;
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'creator_settings' AND column_name = 'mediaMaxItems'
  ) THEN
    ALTER TABLE "creator_settings" ADD COLUMN "mediaMaxItems" integer NOT NULL DEFAULT 10;
  END IF;
END $$;
