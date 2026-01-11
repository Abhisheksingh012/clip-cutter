-- AlterTable
ALTER TABLE "videos" ADD COLUMN     "moments" JSONB,
ADD COLUMN     "processingStage" TEXT NOT NULL DEFAULT 'uploaded';
