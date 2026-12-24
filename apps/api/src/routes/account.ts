import { randomBytes } from 'node:crypto';
import { prisma } from '@hunter-leads/database';
import {
  consultantProfileSchema,
  onboardingRequestSchema,
} from '@hunter-leads/shared';
import { Router } from 'express';
import { googleAuthEnabled } from '../auth.js';
import {
  getSessionContext,
  getWorkspaceContext,
  requireWorkspace,
} from '../middleware/auth-context.js';
import { AppError } from '../middleware/error-handler.js';

export const accountRouter = Router();

const roleMap = {
  OWNER: 'owner',
  ADMIN: 'admin',
  MEMBER: 'member',
} as const;

function slugify(value: string) {
  const base = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 42);
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}

function serializeProfile(profile: {
  displayName: string;
  brandName: string;
  contactEmail: string;
  specialties: string[];
  experience: string;
  cvText: string | null;
}) {
  return {
    displayName: profile.displayName,
    brandName: profile.brandName,
    contactEmail: profile.contactEmail,
    specialties: profile.specialties,
    experience: profile.experience,
    ...(profile.cvText ? { cvText: profile.cvText } : {}),
  };
}

async function viewerFor(user: ReturnType<typeof getSessionContext>['user']) {
  const membership = await prisma.workspaceMember.findFirst({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
    include: { workspace: true, profile: true },
  });

  return {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image ?? null,
    },
    workspace: membership
      ? {
          id: membership.workspace.id,
          name: membership.workspace.name,
          slug: membership.workspace.slug,
          role: roleMap[membership.role],
        }
      : null,
    profile: membership?.profile
      ? serializeProfile(membership.profile)
      : null,
    googleAuthEnabled,
  };
}

accountRouter.get('/me', async (_request, response, next) => {
  try {
    response.json(await viewerFor(getSessionContext(response).user));
  } catch (error) {
    next(error);
  }
});

accountRouter.post('/onboarding', async (request, response, next) => {
  try {
    const input = onboardingRequestSchema.parse(request.body);
    const { user } = getSessionContext(response);
    const existingMembership = await prisma.workspaceMember.findFirst({
      where: { userId: user.id },
      select: { id: true },
    });

    if (existingMembership) {
      throw new AppError(
        'Tu espacio de trabajo ya fue creado.',
        409,
        'ONBOARDING_ALREADY_COMPLETED',
      );
    }

    await prisma.$transaction(async (transaction) => {
      const workspace = await transaction.workspace.create({
        data: { name: input.workspaceName, slug: slugify(input.workspaceName) },
      });
      const membership = await transaction.workspaceMember.create({
        data: {
          workspaceId: workspace.id,
          userId: user.id,
          role: 'OWNER',
        },
      });
      await transaction.consultantProfile.create({
        data: {
          workspaceId: workspace.id,
          membershipId: membership.id,
          displayName: input.displayName,
          brandName: input.brandName,
          contactEmail: input.contactEmail,
          specialties: input.specialties,
          experience: input.experience,
          cvText: input.cvText,
        },
      });
    });

    response.status(201).json(await viewerFor(user));
  } catch (error) {
    next(error);
  }
});

accountRouter.patch(
  '/profile',
  requireWorkspace,
  async (request, response, next) => {
    try {
      const input = consultantProfileSchema.parse(request.body);
      const workspace = getWorkspaceContext(response);
      const profile = await prisma.consultantProfile.upsert({
        where: {
          membershipId_workspaceId: {
            membershipId: workspace.membershipId,
            workspaceId: workspace.id,
          },
        },
        create: {
          workspaceId: workspace.id,
          membershipId: workspace.membershipId,
          ...input,
        },
        update: input,
      });
      response.json(serializeProfile(profile));
    } catch (error) {
      next(error);
    }
  },
);
