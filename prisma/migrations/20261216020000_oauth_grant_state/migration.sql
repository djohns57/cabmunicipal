-- AlterTable
ALTER TABLE "OAuthCredential" ADD COLUMN     "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "lastError" TEXT,
ADD COLUMN     "revokedAt" TIMESTAMP(3);

UPDATE "OAuthCredential" SET "grantedAt" = "updatedAt";
