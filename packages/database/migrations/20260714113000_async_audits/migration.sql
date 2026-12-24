-- CreateEnum
CREATE TYPE "AuditStatus" AS ENUM ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED');

-- Existing rows represent completed synchronous audits.
ALTER TABLE "Audit"
  ADD COLUMN "status" "AuditStatus" NOT NULL DEFAULT 'QUEUED',
  ADD COLUMN "usageEventId" TEXT,
  ADD COLUMN "strategyScores" JSONB,
  ADD COLUMN "assumptions" JSONB NOT NULL DEFAULT '{"monthlyVisits":850,"averageTicket":120,"currentConversionRate":0.012}',
  ADD COLUMN "error" TEXT,
  ADD COLUMN "attemptCount" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "executionToken" TEXT,
  ADD COLUMN "leaseExpiresAt" TIMESTAMP(3),
  ADD COLUMN "startedAt" TIMESTAMP(3),
  ADD COLUMN "completedAt" TIMESTAMP(3),
  ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

  UPDATE "Audit"
SET
  "status" = 'COMPLETED',
  "startedAt" = "createdAt",
  "completedAt" = "createdAt",
  "opportunityEstimate" = jsonb_set(
    "opportunityEstimate",
    '{methodologyVersion}',
    '"1.0"'::jsonb,
    true
  );

ALTER TABLE "Audit"
  ALTER COLUMN "performanceScore" DROP NOT NULL,
  ALTER COLUMN "mobileScore" DROP NOT NULL,
  ALTER COLUMN "seoScore" DROP NOT NULL,
  ALTER COLUMN "conversionScore" DROP NOT NULL,
  ALTER COLUMN "findings" DROP NOT NULL,
  ALTER COLUMN "opportunityEstimate" DROP NOT NULL;

CREATE UNIQUE INDEX "Audit_usageEventId_key" ON "Audit"("usageEventId");
DROP INDEX "Audit_workspaceId_createdAt_idx";
DROP INDEX "Audit_leadId_createdAt_idx";
CREATE INDEX "Audit_workspaceId_status_createdAt_idx" ON "Audit"("workspaceId", "status", "createdAt");
CREATE INDEX "Audit_leadId_status_createdAt_idx" ON "Audit"("leadId", "status", "createdAt");
