import { z } from 'zod';
import { businessKindSchema } from './business.js';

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
  email: z.email().optional(),
  socials: z.array(z.url()),
  /** Los leads anteriores al mapa no tienen tipo ni coordenadas. */
  kind: businessKindSchema.optional(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  country: z.string().optional(),
  /** Identificador en la fuente; enlaza el lead con su punto del mapa. */
  externalId: z.string(),
  status: leadStatusSchema,
  createdAt: z.iso.datetime().optional(),
  updatedAt: z.iso.datetime().optional(),
});

export const listLeadsResponseSchema = z.object({
  leads: z.array(leadSchema),
});

export const updateLeadRequestSchema = z
  .object({
    status: leadStatusSchema.optional(),
    note: z.string().trim().min(2).max(2_000).optional(),
    website: z
      .url({ protocol: /^https?$/, hostname: z.regexes.domain })
      .max(300)
      .optional(),
  })
  .refine((input) => Object.values(input).some((value) => value !== undefined), {
    message: 'Debes actualizar el estado, la web o añadir una nota.',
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
export type UpdateLeadRequest = z.infer<typeof updateLeadRequestSchema>;
export type LeadInteraction = z.infer<typeof interactionSchema>;
