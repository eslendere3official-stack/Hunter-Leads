import { randomBytes } from 'node:crypto';
import { prisma } from '@hunter-leads/database';
import {
  businessKinds,
  consultantProfileSchema,
  skills,
  type ConsultantProfile,
} from '@hunter-leads/shared';
import { Router } from 'express';
import { googleAuthEnabled } from '../auth.js';
import {
  getSessionContext,
  getWorkspaceContext,
  requireWorkspace,
} from '../middleware/auth-context.js';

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
  skills: string[];
  sectors: string[];
  experience: string;
}): ConsultantProfile {
  return {
    displayName: profile.displayName,
    skills: skills.filter((skill) => profile.skills.includes(skill)),
    sectors: businessKinds.filter((kind) => profile.sectors.includes(kind)),
    experience: profile.experience.slice(0, 1_000),
  };
}

/** El espacio se crea solo al entrar: no se pide ningún dato antes de buscar. */
async function ensureWorkspace(user: ReturnType<typeof getSessionContext>['user']) {
  const where = { userId: user.id };
  if (await prisma.workspaceMember.findUnique({ where })) return;
  try {
    await prisma.workspace.create({
      data: {
        name: user.name,
        slug: slugify(user.name),
        members: { create: { userId: user.id, role: 'OWNER' } },
      },
    });
  } catch (error) {
    // Dos pestañas a la vez: la otra petición ya lo creó.
    if (!(await prisma.workspaceMember.findUnique({ where }))) throw error;
  }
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
    const { user } = getSessionContext(response);
    await ensureWorkspace(user);
    response.json(await viewerFor(user));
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
          specialties: [],
        },
        // El CV de versiones anteriores se borra al guardar el perfil nuevo.
        update: { ...input, cvText: null },
      });
      response.json(serializeProfile(profile));
    } catch (error) {
      next(error);
    }
  },
);
