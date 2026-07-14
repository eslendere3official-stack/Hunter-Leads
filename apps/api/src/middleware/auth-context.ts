import { prisma } from '@hunter-leads/database';
import { fromNodeHeaders } from 'better-auth/node';
import type { RequestHandler, Response } from 'express';
import { auth } from '../auth.js';
import { AppError } from './error-handler.js';

export interface SessionContext {
  user: {
    id: string;
    name: string;
    email: string;
    image?: string | null;
  };
}

export interface WorkspaceContext {
  id: string;
  name: string;
  slug: string;
  membershipId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER';
}

type AuthLocals = {
  sessionContext?: SessionContext;
  workspaceContext?: WorkspaceContext;
};

function locals(response: Response): AuthLocals {
  return response.locals as AuthLocals;
}

export const requireSession: RequestHandler = async (
  request,
  response,
  next,
) => {
  try {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    });

    if (!session) {
      throw new AppError(
        'Debes iniciar sesión para continuar.',
        401,
        'AUTHENTICATION_REQUIRED',
      );
    }

    locals(response).sessionContext = { user: session.user };
    next();
  } catch (error) {
    next(error);
  }
};

export const requireWorkspace: RequestHandler = async (
  _request,
  response,
  next,
) => {
  try {
    const session = getSessionContext(response);
    const membership = await prisma.workspaceMember.findFirst({
      where: { userId: session.user.id },
      orderBy: { createdAt: 'asc' },
      include: { workspace: true },
    });

    if (!membership) {
      throw new AppError(
        'Completa el onboarding para crear tu espacio de trabajo.',
        403,
        'ONBOARDING_REQUIRED',
      );
    }

    locals(response).workspaceContext = {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      membershipId: membership.id,
      role: membership.role,
    };
    next();
  } catch (error) {
    next(error);
  }
};

export function getSessionContext(response: Response): SessionContext {
  const context = locals(response).sessionContext;
  if (!context) {
    throw new AppError('No existe una sesión válida.', 401, 'INVALID_SESSION');
  }
  return context;
}

export function getWorkspaceContext(response: Response): WorkspaceContext {
  const context = locals(response).workspaceContext;
  if (!context) {
    throw new AppError(
      'No existe un espacio de trabajo activo.',
      403,
      'WORKSPACE_REQUIRED',
    );
  }
  return context;
}
