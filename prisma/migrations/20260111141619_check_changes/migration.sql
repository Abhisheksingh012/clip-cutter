-- AlterTable
ALTER TABLE "clips" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "transcripts" ALTER COLUMN "updatedAt" DROP DEFAULT;

-- AlterTable
ALTER TABLE "videos" ALTER COLUMN "updatedAt" DROP DEFAULT;
