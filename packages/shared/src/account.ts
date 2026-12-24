import { z } from 'zod';
import { businessKindSchema, skillSchema } from './business.js';

export const consultantProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  skills: z.array(skillSchema).max(20),
  sectors: z.array(businessKindSchema).max(20),
  /** Resumen opcional escrito por la persona. El CV nunca se envía ni se guarda. */
  experience: z.string().trim().max(1_000),
});

export const viewerSchema = z.object({
  user: z.object({
    id: z.string(),
    name: z.string(),
    email: z.email(),
    image: z.url().nullable(),
  }),
  workspace: z
    .object({
      id: z.string(),
      name: z.string(),
      slug: z.string(),
      role: z.enum(['owner', 'admin', 'member']),
    })
    .nullable(),
  profile: consultantProfileSchema.nullable(),
  googleAuthEnabled: z.boolean(),
});

export type ConsultantProfile = z.infer<typeof consultantProfileSchema>;
export type Viewer = z.infer<typeof viewerSchema>;
