import { z } from 'zod';
import { auditResultSchema } from './audit.js';
import { leadSchema } from './lead.js';

export const consultantProfileSchema = z.object({
  displayName: z.string().min(2),
  brandName: z.string().min(2),
  email: z.email(),
  specialties: z.array(z.string()).min(1),
  experience: z.string().min(20),
});

export const createProposalRequestSchema = z.object({
  lead: leadSchema,
  audit: auditResultSchema.optional(),
  consultant: consultantProfileSchema,
});

export const proposalResultSchema = z.object({
  id: z.string(),
  createdAt: z.iso.datetime(),
  source: z.enum(['demo', 'gemini']),
  subject: z.string(),
  executiveSummary: z.string(),
  deliverables: z.array(z.string()),
  estimatedPrice: z
    .object({
      currency: z.literal('EUR'),
      from: z.number().positive(),
      to: z.number().positive(),
    })
    .refine((price) => price.from <= price.to, {
      message: 'El precio mínimo no puede superar al máximo.',
      path: ['from'],
    }),
  email: z.string(),
  whatsapp: z.string(),
});

export type ConsultantProfile = z.infer<typeof consultantProfileSchema>;
export type CreateProposalRequest = z.infer<typeof createProposalRequestSchema>;
export type ProposalResult = z.infer<typeof proposalResultSchema>;
