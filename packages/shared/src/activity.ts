import { z } from 'zod';

export const activitySchema = z.object({
  id: z.string(),
  type: z.enum([
    'search',
    'audit_completed',
    'audit_failed',
    'proposal_created',
    'note',
    'email',
    'whatsapp',
    'call',
    'status_change',
  ]),
  leadId: z.string().nullable(),
  subject: z.string(),
  detail: z.string().nullable(),
  createdAt: z.iso.datetime(),
});

export const listActivityQuerySchema = z.object({
  days: z.coerce.number().int().min(1).max(365).default(30),
});

export const listActivityResponseSchema = z.object({
  activity: z.array(activitySchema),
});

export type Activity = z.infer<typeof activitySchema>;
