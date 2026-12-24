import { z } from 'zod';

export const usageSchema = z.object({
  mode: z.enum(['demo', 'live']),
  dailyLimit: z.number().int().positive(),
  usedToday: z.number().int().nonnegative(),
});

export type Usage = z.infer<typeof usageSchema>;
