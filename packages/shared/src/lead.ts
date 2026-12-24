import { z } from 'zod';

export const leadStatusSchema = z.enum([
  'new',
  'selected',
  'audited',
  'proposal_ready',
  'contacted',
  'replied',
  'won',
  'dismissed',
]);

export const leadCategorySchema = z.enum([
  'active_presence',
  'golden_opportunity',
  'to_contact',
]);

export const leadSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: leadCategorySchema,
  address: z.string(),
  rating: z.number().min(0).max(5),
  reviewCount: z.number().int().nonnegative(),
  phone: z.string().optional(),
  website: z.url().optional(),
  status: leadStatusSchema,
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
});

export const searchLeadsRequestSchema = z.object({
  query: z.string().trim().min(2).max(100),
  location: z.string().trim().min(2).max(120),
});

export const searchLeadsResponseSchema = z.object({
  leads: z.array(leadSchema),
  provider: z.enum(['demo', 'google_places']),
  searchedAt: z.iso.datetime(),
});

export const listLeadsResponseSchema = z.object({
  leads: z.array(leadSchema),
});

export const updateLeadRequestSchema = z
  .object({
    status: leadStatusSchema.optional(),
    note: z.string().trim().min(2).max(2_000).optional(),
  })
  .refine((input) => input.status !== undefined || input.note !== undefined, {
    message: 'Debes actualizar el estado o añadir una nota.',
  });

export const interactionSchema = z.object({
  id: z.string(),
  type: z.enum(['note', 'email', 'whatsapp', 'call', 'status_change']),
  body: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const leadInteractionsResponseSchema = z.object({
  interactions: z.array(interactionSchema),
});

export type Lead = z.infer<typeof leadSchema>;
export type LeadStatus = z.infer<typeof leadStatusSchema>;
export type LeadCategory = z.infer<typeof leadCategorySchema>;
export type SearchLeadsRequest = z.infer<typeof searchLeadsRequestSchema>;
export type SearchLeadsResponse = z.infer<typeof searchLeadsResponseSchema>;
export type UpdateLeadRequest = z.infer<typeof updateLeadRequestSchema>;
export type LeadInteraction = z.infer<typeof interactionSchema>;
