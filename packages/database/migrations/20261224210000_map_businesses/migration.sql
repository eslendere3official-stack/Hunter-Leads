-- AlterTable
ALTER TABLE "ConsultantProfile" ADD COLUMN     "sectors" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "skills" TEXT[] DEFAULT ARRAY[]::TEXT[],
ALTER COLUMN "brandName" SET DEFAULT '',
ALTER COLUMN "contactEmail" SET DEFAULT '';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "country" TEXT,
ADD COLUMN     "email" TEXT,
ADD COLUMN     "kind" TEXT,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "socials" TEXT[] DEFAULT ARRAY[]::TEXT[];
