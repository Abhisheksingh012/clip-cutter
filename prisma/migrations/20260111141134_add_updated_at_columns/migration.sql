/*
  Warnings:

  - Added the required column `updatedAt` to the `clips` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `transcripts` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `videos` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
-- Add updatedAt column with default value for existing rows
ALTER TABLE "clips" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
-- Add updatedAt column with default value for existing rows
ALTER TABLE "transcripts" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
-- Add updatedAt column with default value for existing rows
ALTER TABLE "videos" ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "clips_videoId_idx" ON "clips"("videoId");

-- CreateIndex
CREATE INDEX "clips_createdAt_idx" ON "clips"("createdAt");

-- CreateIndex
CREATE INDEX "transcripts_videoId_idx" ON "transcripts"("videoId");

-- CreateIndex
CREATE INDEX "videos_status_idx" ON "videos"("status");

-- CreateIndex
CREATE INDEX "videos_uploadedAt_idx" ON "videos"("uploadedAt");
