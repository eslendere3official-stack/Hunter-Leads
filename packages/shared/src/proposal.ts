import { z } from 'zod';
import { serviceIdSchema } from './business.js';

export const priceRangeSchema = z
  .object({
    currency: z.enum(['EUR', 'USD']),
    from: z.number().nonnegative().max(10_000_000),
    to: z.number().nonnegative().max(10_000_000),
  })
  .refine((price) => price.from <= price.to, {
    message: 'El precio mínimo no puede superar al máximo.',
    path: ['from'],
  });

export const proposalContentSchema = z.object({
  subject: z.string().trim().min(1).max(300),
  executiveSummary: z.string().trim().min(1).max(5_000),
  deliverables: z.array(z.string().trim().min(1).max(500)).min(1).max(20),
  estimatedPrice: priceRangeSchema,
  email: z.string().trim().min(1).max(10_000),
  whatsapp: z.string().trim().min(1).max(4_000),
});

export const proposalChannelSchema = z.enum(['email', 'whatsapp']);

export const proposalSchema = proposalContentSchema.extend({
  id: z.string(),
  leadId: z.string(),
  auditId: z.string().nullable(),
  source: z.enum(['demo', 'gemini']),
  sentAt: z.iso.datetime().nullable(),
  sentChannel: proposalChannelSchema.nullable(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export const createProposalRequestSchema = z.object({
  leadId: z.string().min(1),
  services: z
    .array(
      z.object({
        id: serviceIdSchema,
        price: z.number().nonnegative().max(1_000_000),
      }),
    )
    .min(1)
    .max(10),
  tone: z.enum(['close', 'formal']),
});

export const updateProposalRequestSchema = proposalContentSchema;

export const markProposalSentRequestSchema = z.object({
  channel: proposalChannelSchema,
});

export const listProposalsResponseSchema = z.object({
  proposals: z.array(proposalSchema),
});

export type ProposalContent = z.infer<typeof proposalContentSchema>;
export type ProposalChannel = z.infer<typeof proposalChannelSchema>;
export type Proposal = z.infer<typeof proposalSchema>;
export type ProposalTone = CreateProposalRequest['tone'];
export type CreateProposalRequest = z.infer<typeof createProposalRequestSchema>;
export type UpdateProposalRequest = z.infer<typeof updateProposalRequestSchema>;
