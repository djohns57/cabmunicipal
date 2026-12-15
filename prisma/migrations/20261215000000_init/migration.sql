-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "OrganizationType" AS ENUM ('MUNICIPALITY', 'COUNTY', 'STATE_AGENCY', 'SCHOOL_DISTRICT', 'REGIONAL_BODY', 'UTILITY', 'NEWS_OUTLET', 'OTHER');

-- CreateEnum
CREATE TYPE "AreaType" AS ENUM ('TOWN', 'COUNTY', 'REGION', 'STATE');

-- CreateEnum
CREATE TYPE "SourceCategory" AS ENUM ('AGENDAS_MINUTES', 'PUBLIC_NOTICES', 'PRESS_RELEASES', 'MEETING_VIDEO', 'PLANNING_ZONING', 'EMERGENCY_ALERTS', 'BUDGET_FINANCE', 'TRANSPORTATION', 'UTILITIES', 'SCHOOLS', 'STATE_GOVERNMENT', 'NEWS', 'OTHER');

-- CreateEnum
CREATE TYPE "RetrievalMethod" AS ENUM ('RSS', 'API', 'HTML_LIST', 'HTML_PAGE', 'PDF_INDEX', 'VIDEO_INDEX', 'EMAIL_SUBSCRIPTION', 'MANUAL');

-- CreateEnum
CREATE TYPE "Reliability" AS ENUM ('OFFICIAL_PRIMARY', 'OFFICIAL_SECONDARY', 'REPUTABLE_NEWS', 'OTHER');

-- CreateEnum
CREATE TYPE "MonitoringStatus" AS ENUM ('NOT_IMPLEMENTED', 'MONITORED', 'DEGRADED', 'FAILING', 'DISABLED');

-- CreateEnum
CREATE TYPE "CheckOutcome" AS ENUM ('SUCCESS_NO_CHANGE', 'SUCCESS_CHANGED', 'FAILED', 'BLOCKED_BY_ROBOTS', 'INACCESSIBLE');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('AGENDA', 'AGENDA_PACKET', 'MINUTES', 'PUBLIC_NOTICE', 'PRESS_RELEASE', 'ORDINANCE', 'RESOLUTION', 'BUDGET', 'STAFF_REPORT', 'APPLICATION', 'WEB_PAGE', 'VIDEO', 'EMERGENCY_ALERT', 'NEWS_ARTICLE', 'OTHER');

-- CreateEnum
CREATE TYPE "ExtractionStatus" AS ENUM ('PENDING', 'EXTRACTED', 'PARTIAL', 'FAILED', 'UNSUPPORTED');

-- CreateEnum
CREATE TYPE "MeetingBody" AS ENUM ('TOWN_COUNCIL', 'COUNTY_COMMISSION', 'PLANNING_BOARD', 'BOARD_OF_ADJUSTMENT', 'SCHOOL_BOARD', 'OTHER');

-- CreateEnum
CREATE TYPE "MeetingStatus" AS ENUM ('SCHEDULED', 'HELD', 'CANCELLED', 'POSTPONED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AgendaOutcome" AS ENUM ('PENDING', 'APPROVED', 'APPROVED_AMENDED', 'REJECTED', 'DEFERRED', 'WITHDRAWN', 'TABLED', 'NO_ACTION', 'INFORMATIONAL', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "TranscriptStatus" AS ENUM ('PENDING', 'COMPLETE', 'FAILED');

-- CreateEnum
CREATE TYPE "IntelCategory" AS ENUM ('TOWN_COUNCIL', 'COUNTY_COMMISSION', 'ZONING_LAND_USE', 'PUBLIC_HEARINGS', 'DEVELOPMENT', 'TRANSPORTATION', 'UTILITIES_INFRASTRUCTURE', 'BUDGET_FINANCE', 'PUBLIC_SAFETY', 'ADMINISTRATION', 'SCHOOLS', 'ECONOMIC_DEVELOPMENT', 'REGIONAL_STATE');

-- CreateEnum
CREATE TYPE "Priority" AS ENUM ('CRITICAL', 'HIGH', 'ROUTINE', 'LOW');

-- CreateEnum
CREATE TYPE "EvidenceType" AS ENUM ('CONFIRMED_FACT', 'OFFICIAL_PROPOSAL', 'PUBLIC_COMMENT', 'AI_INTERPRETATION', 'UNVERIFIED');

-- CreateEnum
CREATE TYPE "Confidence" AS ENUM ('HIGH', 'MEDIUM', 'LOW');

-- CreateEnum
CREATE TYPE "IssueStatus" AS ENUM ('PROPOSED', 'UNDER_REVIEW', 'HEARING_SCHEDULED', 'PENDING_DECISION', 'APPROVED', 'APPROVED_WITH_CONDITIONS', 'REJECTED', 'DEFERRED', 'WITHDRAWN', 'IN_PROGRESS', 'COMPLETED', 'CLOSED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "IssueMatchStatus" AS ENUM ('CONFIRMED', 'SUGGESTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "AlertStatus" AS ENUM ('PENDING_VALIDATION', 'VALIDATED', 'SENT', 'SUPPRESSED_DUPLICATE', 'FAILED');

-- CreateEnum
CREATE TYPE "BriefingStatus" AS ENUM ('BUILDING', 'VALIDATION_FAILED', 'READY', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('QUEUED', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('QUEUED', 'RUNNING', 'SUCCEEDED', 'FAILED', 'RETRY_SCHEDULED', 'ABANDONED');

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "timezone" TEXT NOT NULL DEFAULT 'America/New_York',
    "briefingEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL,
    "windowStart" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "GeographicArea" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "AreaType" NOT NULL,
    "parentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GeographicArea_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Organization" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "OrganizationType" NOT NULL,
    "website" TEXT,
    "areaId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Organization_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Source" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "category" "SourceCategory" NOT NULL,
    "retrievalMethod" "RetrievalMethod" NOT NULL,
    "adapterKey" TEXT,
    "adapterConfig" JSONB,
    "checkIntervalMinutes" INTEGER NOT NULL DEFAULT 360,
    "reliability" "Reliability" NOT NULL,
    "monitoringStatus" "MonitoringStatus" NOT NULL DEFAULT 'NOT_IMPLEMENTED',
    "active" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "accessVerifiedAt" TIMESTAMP(3),
    "accessNotes" TEXT,
    "lastCheckedAt" TIMESTAMP(3),
    "lastSuccessAt" TIMESTAMP(3),
    "lastChangeAt" TIMESTAMP(3),
    "consecutiveFailures" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Source_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SourceArea" (
    "sourceId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    CONSTRAINT "SourceArea_pkey" PRIMARY KEY ("sourceId","areaId")
);

-- CreateTable
CREATE TABLE "SourceCheck" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "jobId" TEXT,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "outcome" "CheckOutcome",
    "httpStatus" INTEGER,
    "contentHash" TEXT,
    "itemsFound" INTEGER NOT NULL DEFAULT 0,
    "newDocuments" INTEGER NOT NULL DEFAULT 0,
    "changedDocuments" INTEGER NOT NULL DEFAULT 0,
    "errorMessage" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "SourceCheck_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "canonicalUrl" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "firstSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "latestVersionId" TEXT,
    "meetingId" TEXT,
    "duplicateOfId" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentVersion" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "retrievedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "contentHash" TEXT NOT NULL,
    "mimeType" TEXT,
    "byteSize" INTEGER,
    "blobUrl" TEXT,
    "extractionStatus" "ExtractionStatus" NOT NULL DEFAULT 'PENDING',
    "extractedText" TEXT,
    "extractionError" TEXT,
    "extractorVersion" TEXT,

    CONSTRAINT "DocumentVersion_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Meeting" (
    "id" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "body" "MeetingBody" NOT NULL,
    "title" TEXT NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "location" TEXT,
    "status" "MeetingStatus" NOT NULL DEFAULT 'SCHEDULED',
    "videoUrl" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Meeting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgendaItem" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "itemNumber" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "sourceDocumentId" TEXT,
    "sourceExcerpt" TEXT,
    "isPublicHearing" BOOLEAN NOT NULL DEFAULT false,
    "proposedAction" TEXT,
    "outcome" "AgendaOutcome" NOT NULL DEFAULT 'PENDING',
    "outcomeEvidence" TEXT,
    "voteSummary" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgendaItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Transcript" (
    "id" TEXT NOT NULL,
    "meetingId" TEXT NOT NULL,
    "recordingUrl" TEXT NOT NULL,
    "status" "TranscriptStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "language" TEXT,
    "durationSec" INTEGER,
    "segments" JSONB,
    "blobUrl" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Transcript_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntelligenceItem" (
    "id" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "headline" TEXT NOT NULL,
    "organizationId" TEXT,
    "category" "IntelCategory" NOT NULL,
    "secondaryCategories" "IntelCategory"[],
    "priority" "Priority" NOT NULL,
    "confidence" "Confidence" NOT NULL,
    "evidenceType" "EvidenceType" NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "eventAt" TIMESTAMP(3),
    "summary" TEXT NOT NULL,
    "whatHappened" TEXT NOT NULL,
    "whyItMatters" TEXT NOT NULL,
    "implications" TEXT,
    "entities" JSONB,
    "currentStatus" TEXT,
    "nextMilestone" TEXT,
    "nextMilestoneAt" TIMESTAMP(3),
    "relevanceRationale" TEXT NOT NULL,
    "aiProvider" TEXT NOT NULL,
    "aiModel" TEXT NOT NULL,
    "promptVersion" TEXT NOT NULL,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "IntelligenceItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IntelligenceItemArea" (
    "itemId" TEXT NOT NULL,
    "areaId" TEXT NOT NULL,

    CONSTRAINT "IntelligenceItemArea_pkey" PRIMARY KEY ("itemId","areaId")
);

-- CreateTable
CREATE TABLE "IntelligenceItemSource" (
    "itemId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "documentVersionId" TEXT,
    "excerpt" TEXT,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "IntelligenceItemSource_pkey" PRIMARY KEY ("itemId","documentId")
);

-- CreateTable
CREATE TABLE "Issue" (
    "id" TEXT NOT NULL,
    "reference" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "category" "IntelCategory" NOT NULL,
    "areaId" TEXT,
    "locationText" TEXT,
    "parcelIds" TEXT[],
    "status" "IssueStatus" NOT NULL DEFAULT 'PROPOSED',
    "finalDisposition" "IssueStatus",
    "firstDetectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "nextMilestone" TEXT,
    "nextMilestoneAt" TIMESTAMP(3),
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Issue_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssueOrganization" (
    "issueId" TEXT NOT NULL,
    "organizationId" TEXT NOT NULL,
    "role" TEXT,

    CONSTRAINT "IssueOrganization_pkey" PRIMARY KEY ("issueId","organizationId")
);

-- CreateTable
CREATE TABLE "IssueEvent" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fromStatus" "IssueStatus",
    "toStatus" "IssueStatus",
    "description" TEXT NOT NULL,
    "evidenceDocumentId" TEXT,
    "evidenceExcerpt" TEXT,
    "evidenceUrl" TEXT,
    "confidence" "Confidence" NOT NULL,
    "aiModel" TEXT,
    "promptVersion" TEXT,

    CONSTRAINT "IssueEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "IssueDocument" (
    "id" TEXT NOT NULL,
    "issueId" TEXT NOT NULL,
    "documentId" TEXT,
    "meetingId" TEXT,
    "agendaItemId" TEXT,
    "intelligenceItemId" TEXT,
    "matchStatus" "IssueMatchStatus" NOT NULL DEFAULT 'SUGGESTED',
    "matchConfidence" "Confidence" NOT NULL,
    "matchRationale" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),

    CONSTRAINT "IssueDocument_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AlertRule" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "minPriority" "Priority" NOT NULL DEFAULT 'CRITICAL',
    "categories" "IntelCategory"[],
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AlertRule_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" TEXT NOT NULL,
    "intelligenceItemId" TEXT NOT NULL,
    "dedupeKey" TEXT NOT NULL,
    "escalationOf" TEXT,
    "priority" "Priority" NOT NULL,
    "status" "AlertStatus" NOT NULL DEFAULT 'PENDING_VALIDATION',
    "detectedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "validatedAt" TIMESTAMP(3),
    "validationNotes" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,

    CONSTRAINT "Alert_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Briefing" (
    "id" TEXT NOT NULL,
    "briefingDate" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "status" "BriefingStatus" NOT NULL DEFAULT 'BUILDING',
    "subject" TEXT,
    "html" TEXT,
    "text" TEXT,
    "validationErrors" JSONB,
    "aiModel" TEXT,
    "promptVersion" TEXT,
    "isTest" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "Briefing_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BriefingItem" (
    "briefingId" TEXT NOT NULL,
    "intelligenceItemId" TEXT NOT NULL,
    "section" TEXT NOT NULL,
    "position" INTEGER NOT NULL,

    CONSTRAINT "BriefingItem_pkey" PRIMARY KEY ("briefingId","intelligenceItemId")
);

-- CreateTable
CREATE TABLE "Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'EMAIL',
    "idempotencyKey" TEXT NOT NULL,
    "briefingId" TEXT,
    "alertId" TEXT,
    "provider" TEXT NOT NULL,
    "providerMessageId" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sentAt" TIMESTAMP(3),

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProcessingJob" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "maxAttempts" INTEGER NOT NULL DEFAULT 3,
    "payload" JSONB,
    "result" JSONB,
    "lastError" TEXT,
    "scheduledFor" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "startedAt" TIMESTAMP(3),
    "finishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProcessingJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "actor" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "details" JSONB,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE UNIQUE INDEX "GeographicArea_slug_key" ON "GeographicArea"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Organization_slug_key" ON "Organization"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Source_slug_key" ON "Source"("slug");

-- CreateIndex
CREATE INDEX "Source_active_monitoringStatus_idx" ON "Source"("active", "monitoringStatus");

-- CreateIndex
CREATE INDEX "SourceCheck_sourceId_startedAt_idx" ON "SourceCheck"("sourceId", "startedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Document_latestVersionId_key" ON "Document"("latestVersionId");

-- CreateIndex
CREATE INDEX "Document_publishedAt_idx" ON "Document"("publishedAt" DESC);

-- CreateIndex
CREATE INDEX "Document_kind_idx" ON "Document"("kind");

-- CreateIndex
CREATE UNIQUE INDEX "Document_sourceId_canonicalUrl_key" ON "Document"("sourceId", "canonicalUrl");

-- CreateIndex
CREATE INDEX "DocumentVersion_contentHash_idx" ON "DocumentVersion"("contentHash");

-- CreateIndex
CREATE UNIQUE INDEX "DocumentVersion_documentId_contentHash_key" ON "DocumentVersion"("documentId", "contentHash");

-- CreateIndex
CREATE INDEX "Meeting_startsAt_idx" ON "Meeting"("startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "Meeting_organizationId_body_startsAt_key" ON "Meeting"("organizationId", "body", "startsAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgendaItem_meetingId_itemNumber_title_key" ON "AgendaItem"("meetingId", "itemNumber", "title");

-- CreateIndex
CREATE UNIQUE INDEX "Transcript_meetingId_recordingUrl_model_key" ON "Transcript"("meetingId", "recordingUrl", "model");

-- CreateIndex
CREATE UNIQUE INDEX "IntelligenceItem_dedupeKey_key" ON "IntelligenceItem"("dedupeKey");

-- CreateIndex
CREATE INDEX "IntelligenceItem_priority_createdAt_idx" ON "IntelligenceItem"("priority", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "IntelligenceItem_category_createdAt_idx" ON "IntelligenceItem"("category", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "IntelligenceItem_publishedAt_idx" ON "IntelligenceItem"("publishedAt" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "Issue_reference_key" ON "Issue"("reference");

-- CreateIndex
CREATE INDEX "Issue_status_lastUpdatedAt_idx" ON "Issue"("status", "lastUpdatedAt" DESC);

-- CreateIndex
CREATE INDEX "IssueEvent_issueId_occurredAt_idx" ON "IssueEvent"("issueId", "occurredAt");

-- CreateIndex
CREATE INDEX "IssueDocument_issueId_idx" ON "IssueDocument"("issueId");

-- CreateIndex
CREATE INDEX "IssueDocument_matchStatus_idx" ON "IssueDocument"("matchStatus");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_dedupeKey_key" ON "Alert"("dedupeKey");

-- CreateIndex
CREATE UNIQUE INDEX "Briefing_briefingDate_key" ON "Briefing"("briefingDate");

-- CreateIndex
CREATE UNIQUE INDEX "Notification_idempotencyKey_key" ON "Notification"("idempotencyKey");

-- CreateIndex
CREATE UNIQUE INDEX "ProcessingJob_idempotencyKey_key" ON "ProcessingJob"("idempotencyKey");

-- CreateIndex
CREATE INDEX "ProcessingJob_status_scheduledFor_idx" ON "ProcessingJob"("status", "scheduledFor");

-- CreateIndex
CREATE INDEX "ProcessingJob_type_createdAt_idx" ON "ProcessingJob"("type", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt" DESC);

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- AddForeignKey
ALTER TABLE "GeographicArea" ADD CONSTRAINT "GeographicArea_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "GeographicArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Organization" ADD CONSTRAINT "Organization_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "GeographicArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Source" ADD CONSTRAINT "Source_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceArea" ADD CONSTRAINT "SourceArea_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceArea" ADD CONSTRAINT "SourceArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "GeographicArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceCheck" ADD CONSTRAINT "SourceCheck_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SourceCheck" ADD CONSTRAINT "SourceCheck_jobId_fkey" FOREIGN KEY ("jobId") REFERENCES "ProcessingJob"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "Source"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_latestVersionId_fkey" FOREIGN KEY ("latestVersionId") REFERENCES "DocumentVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Document" ADD CONSTRAINT "Document_duplicateOfId_fkey" FOREIGN KEY ("duplicateOfId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentVersion" ADD CONSTRAINT "DocumentVersion_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Meeting" ADD CONSTRAINT "Meeting_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaItem" ADD CONSTRAINT "AgendaItem_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AgendaItem" ADD CONSTRAINT "AgendaItem_sourceDocumentId_fkey" FOREIGN KEY ("sourceDocumentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Transcript" ADD CONSTRAINT "Transcript_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceItem" ADD CONSTRAINT "IntelligenceItem_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceItemArea" ADD CONSTRAINT "IntelligenceItemArea_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "IntelligenceItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceItemArea" ADD CONSTRAINT "IntelligenceItemArea_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "GeographicArea"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceItemSource" ADD CONSTRAINT "IntelligenceItemSource_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "IntelligenceItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IntelligenceItemSource" ADD CONSTRAINT "IntelligenceItemSource_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Issue" ADD CONSTRAINT "Issue_areaId_fkey" FOREIGN KEY ("areaId") REFERENCES "GeographicArea"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueOrganization" ADD CONSTRAINT "IssueOrganization_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueOrganization" ADD CONSTRAINT "IssueOrganization_organizationId_fkey" FOREIGN KEY ("organizationId") REFERENCES "Organization"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueEvent" ADD CONSTRAINT "IssueEvent_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDocument" ADD CONSTRAINT "IssueDocument_issueId_fkey" FOREIGN KEY ("issueId") REFERENCES "Issue"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDocument" ADD CONSTRAINT "IssueDocument_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDocument" ADD CONSTRAINT "IssueDocument_meetingId_fkey" FOREIGN KEY ("meetingId") REFERENCES "Meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDocument" ADD CONSTRAINT "IssueDocument_agendaItemId_fkey" FOREIGN KEY ("agendaItemId") REFERENCES "AgendaItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "IssueDocument" ADD CONSTRAINT "IssueDocument_intelligenceItemId_fkey" FOREIGN KEY ("intelligenceItemId") REFERENCES "IntelligenceItem"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Alert" ADD CONSTRAINT "Alert_intelligenceItemId_fkey" FOREIGN KEY ("intelligenceItemId") REFERENCES "IntelligenceItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BriefingItem" ADD CONSTRAINT "BriefingItem_briefingId_fkey" FOREIGN KEY ("briefingId") REFERENCES "Briefing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BriefingItem" ADD CONSTRAINT "BriefingItem_intelligenceItemId_fkey" FOREIGN KEY ("intelligenceItemId") REFERENCES "IntelligenceItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_briefingId_fkey" FOREIGN KEY ("briefingId") REFERENCES "Briefing"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Notification" ADD CONSTRAINT "Notification_alertId_fkey" FOREIGN KEY ("alertId") REFERENCES "Alert"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditLog" ADD CONSTRAINT "AuditLog_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

