-- AlterTable
ALTER TABLE "Transcript" ADD COLUMN "origin" TEXT NOT NULL DEFAULT 'official',
ADD COLUMN "billedSeconds" INTEGER NOT NULL DEFAULT 0;

-- Existing caption-file transcripts
UPDATE "Transcript" SET "origin" = 'caption-file' WHERE "model" = 'caption-file';

-- CreateTable
CREATE TABLE "AppSetting" (
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AppSetting_pkey" PRIMARY KEY ("key")
);
