import { z } from 'zod';

const scoreSchema = z.number().int().min(0).max(100);

export const auditFindingSchema = z.object({
  id: z.string(),
  severity: z.enum(['critical', 'warning', 'opportunity', 'passed']),
  title: z.string(),
  description: z.string(),
});

export const opportunityEstimateSchema = z
  .object({
    currency: z.literal('EUR'),
    low: z.number().nonnegative(),
    expected: z.number().nonnegative(),
    high: z.number().nonnegative(),
    assumptions: z.object({
      monthlyVisits: z.number().int().positive(),
      averageTicket: z.number().positive(),
      currentConversionRate: z.number().min(0).max(1),
      recoverableConversionRate: z.number().min(0).max(1),
    }),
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

export const auditResultSchema = z.object({
  id: z.string(),
  leadId: z.string().optional(),
  website: z.url(),
  createdAt: z.iso.datetime(),
  source: z.enum(['demo', 'pagespeed']),
  scores: z.object({
    performance: scoreSchema,
    mobile: scoreSchema,
    seo: scoreSchema,
    conversion: scoreSchema,
  }),
  findings: z.array(auditFindingSchema),
  opportunity: opportunityEstimateSchema,
});

export const createAuditRequestSchema = z.object({
  leadId: z.string().optional(),
  website: z.url(),
});

export type AuditFinding = z.infer<typeof auditFindingSchema>;
export type AuditResult = z.infer<typeof auditResultSchema>;
export type CreateAuditRequest = z.infer<typeof createAuditRequestSchema>;
