import type { Audit as DatabaseAudit } from '@hunter-leads/database';
import type { Audit } from '@hunter-leads/shared';
import {
  auditAssumptionsSchema,
  auditFindingSchema,
  auditStrategyScoresSchema,
  opportunityEstimateSchema,
} from '@hunter-leads/shared';
import { z } from 'zod';

const findingsSchema = z.array(auditFindingSchema);

const statusMap: Record<DatabaseAudit['status'], Audit['status']> = {
  QUEUED: 'queued',
  RUNNING: 'running',
  COMPLETED: 'completed',
  FAILED: 'failed',
};

const sourceMap: Record<DatabaseAudit['source'], Audit['source']> = {
  DEMO: 'demo',
  PAGESPEED: 'pagespeed',
};

export function serializeAudit(audit: DatabaseAudit): Audit {
  const hasScores =
    audit.performanceScore !== null &&
    audit.mobileScore !== null &&
    audit.seoScore !== null &&
    audit.conversionScore !== null;

  return {
    id: audit.id,
    leadId: audit.leadId,
    website: audit.website,
    status: statusMap[audit.status],
    source: sourceMap[audit.source],
    attemptCount: audit.attemptCount,
    createdAt: audit.createdAt.toISOString(),
    updatedAt: audit.updatedAt.toISOString(),
    startedAt: audit.startedAt?.toISOString() ?? null,
    completedAt: audit.completedAt?.toISOString() ?? null,
    error: audit.error,
    assumptions: auditAssumptionsSchema.parse(audit.assumptions),
    scores: hasScores
      ? {
          performance: audit.performanceScore!,
          mobile: audit.mobileScore!,
          seo: audit.seoScore!,
          conversion: audit.conversionScore!,
        }
      : null,
    strategies: audit.strategyScores
      ? auditStrategyScoresSchema.parse(audit.strategyScores)
      : null,
    findings: audit.findings ? findingsSchema.parse(audit.findings) : null,
    opportunity: audit.opportunityEstimate
      ? opportunityEstimateSchema.parse(audit.opportunityEstimate)
      : null,
  };
}
