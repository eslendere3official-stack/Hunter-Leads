import { z } from 'zod';

const scoreSchema = z.number().int().min(0).max(100);

export const auditStatusSchema = z.enum([
  'queued',
  'running',
  'completed',
  'failed',
]);

export const auditScoreSetSchema = z.object({
  performance: scoreSchema,
  mobile: scoreSchema,
  seo: scoreSchema,
  conversion: scoreSchema,
});

export const lighthouseStrategyScoreSchema = z.object({
  performance: scoreSchema,
  accessibility: scoreSchema,
  bestPractices: scoreSchema,
  seo: scoreSchema,
});

export const auditStrategyScoresSchema = z.object({
  mobile: lighthouseStrategyScoreSchema,
  desktop: lighthouseStrategyScoreSchema,
});

export const auditFindingSchema = z.object({
  id: z.string(),
  severity: z.enum(['critical', 'warning', 'opportunity', 'passed']),
  title: z.string(),
  description: z.string(),
});

export const auditAssumptionsSchema = z.object({
  monthlyVisits: z.number().int().min(1).max(10_000_000),
  averageTicket: z.number().min(1).max(1_000_000),
  currentConversionRate: z.number().min(0).max(1),
});

export const defaultAuditAssumptions = {
  monthlyVisits: 850,
  averageTicket: 120,
  currentConversionRate: 0.012,
} as const;

export const opportunityEstimateSchema = z
  .object({
    currency: z.literal('EUR'),
    low: z.number().nonnegative(),
    expected: z.number().nonnegative(),
    high: z.number().nonnegative(),
    assumptions: auditAssumptionsSchema.extend({
      recoverableConversionRate: z.number().min(0).max(1),
    }),
    methodologyVersion: z.literal('1.0'),
    disclaimer: z.string(),
  })
  .refine((estimate) => estimate.low <= estimate.expected, {
    message: 'El escenario conservador no puede superar al esperado.',
    path: ['low'],
  })
  .refine((estimate) => estimate.expected <= estimate.high, {
    message: 'El escenario esperado no puede superar al optimista.',
    path: ['high'],
  });

export function calculateOpportunity(
  scores: AuditScoreSet,
  assumptions: AuditAssumptions,
): OpportunityEstimate {
  const averageScore =
    Object.values(scores).reduce((sum, score) => sum + score, 0) / 4;
  const weaknessFactor = Math.max(0, (100 - averageScore) / 100);
  const recoverableConversionRate = Number(
    Math.min(
      assumptions.currentConversionRate * 0.5,
      assumptions.currentConversionRate * weaknessFactor * 0.35,
    ).toFixed(4),
  );
  const expected = Math.round(
    assumptions.monthlyVisits *
      assumptions.averageTicket *
      recoverableConversionRate,
  );

  return opportunityEstimateSchema.parse({
    currency: 'EUR',
    low: Math.round(expected * 0.5),
    expected,
    high: Math.round(expected * 1.5),
    assumptions: { ...assumptions, recoverableConversionRate },
    methodologyVersion: '1.0',
    disclaimer:
      'Escenario orientativo calculado con tus supuestos; no representa tráfico, conversiones ni pérdidas financieras confirmadas.',
  });
}

export const auditResultSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  website: z.url(),
  createdAt: z.iso.datetime(),
  completedAt: z.iso.datetime(),
  source: z.enum(['demo', 'pagespeed']),
  scores: auditScoreSetSchema,
  strategies: auditStrategyScoresSchema,
  findings: z.array(auditFindingSchema),
  opportunity: opportunityEstimateSchema,
});

export const auditSchema = z.object({
  id: z.string(),
  leadId: z.string(),
  website: z.url(),
  status: auditStatusSchema,
  source: z.enum(['demo', 'pagespeed']),
  attemptCount: z.number().int().nonnegative(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  startedAt: z.iso.datetime().nullable(),
  completedAt: z.iso.datetime().nullable(),
  error: z.string().nullable(),
  assumptions: auditAssumptionsSchema,
  scores: auditScoreSetSchema.nullable(),
  strategies: auditStrategyScoresSchema.nullable(),
  findings: z.array(auditFindingSchema).nullable(),
  opportunity: opportunityEstimateSchema.nullable(),
});

export const createAuditRequestSchema = z.object({
  leadId: z.string().min(1),
  assumptions: auditAssumptionsSchema.optional(),
});

export const listAuditsQuerySchema = z.object({
  leadId: z.string().min(1).optional(),
});

export const listAuditsResponseSchema = z.object({
  audits: z.array(auditSchema),
});

export const updateOpportunityRequestSchema = z.object({
  assumptions: auditAssumptionsSchema,
});

export type AuditStatus = z.infer<typeof auditStatusSchema>;
export type AuditScoreSet = z.infer<typeof auditScoreSetSchema>;
export type AuditStrategyScores = z.infer<typeof auditStrategyScoresSchema>;
export type AuditFinding = z.infer<typeof auditFindingSchema>;
export type AuditAssumptions = z.infer<typeof auditAssumptionsSchema>;
export type OpportunityEstimate = z.infer<typeof opportunityEstimateSchema>;
export type AuditResult = z.infer<typeof auditResultSchema>;
export type Audit = z.infer<typeof auditSchema>;
export type CreateAuditRequest = z.infer<typeof createAuditRequestSchema>;
export type UpdateOpportunityRequest = z.infer<
  typeof updateOpportunityRequestSchema
>;

export interface AuditJobData {
  auditId: string;
  workspaceId: string;
}
