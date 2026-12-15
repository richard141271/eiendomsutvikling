-- Legger til eier på Project (prosjekt-IDOR-fiks).
-- ownerId = NULL betyr "eldre" prosjekt (uten eiendomskobling) og er kun synlig for OWNER-rollen.
-- Idempotent og reversibel.

-- Reverse (rollback):
--   DROP INDEX IF EXISTS "Project_ownerId_idx";
--   ALTER TABLE "Project" DROP CONSTRAINT IF EXISTS "Project_ownerId_fkey";
--   ALTER TABLE "Project" DROP COLUMN IF EXISTS "ownerId";

-- AlterTable
ALTER TABLE "Project" ADD COLUMN IF NOT EXISTS "ownerId" TEXT;

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'Project_ownerId_fkey'
  ) THEN
    ALTER TABLE "Project"
      ADD CONSTRAINT "Project_ownerId_fkey"
      FOREIGN KEY ("ownerId") REFERENCES "User"("id")
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "Project_ownerId_idx" ON "Project"("ownerId");

-- Backfill: koble prosjekter med eiendom til eiendommens eier.
UPDATE "Project" p
SET "ownerId" = prop."ownerId"
FROM "Property" prop
WHERE p."propertyId" = prop."id"
  AND p."ownerId" IS NULL;
