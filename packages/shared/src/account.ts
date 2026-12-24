import { z } from 'zod';

export const consultantProfileSchema = z.object({
  displayName: z.string().trim().min(2).max(80),
  brandName: z.string().trim().min(2).max(100),
  contactEmail: z.email(),
  specialties: z.array(z.string().trim().min(2).max(50)).min(1).max(12),
  experience: z.string().trim().min(20).max(5_000),
  cvText: z.string().trim().max(20_000).optional(),
});

export const onboardingRequestSchema = consultantProfileSchema.extend({
  workspaceName: z.string().trim().min(2).max(100),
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
export type OnboardingRequest = z.infer<typeof onboardingRequestSchema>;
export type Viewer = z.infer<typeof viewerSchema>;
