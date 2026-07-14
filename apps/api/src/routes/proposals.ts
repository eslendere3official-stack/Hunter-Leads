import { prisma } from '@hunter-leads/database';
import type {
  LeadCategory,
  LeadStatus,
} from '@hunter-leads/database';
import { createProposalRequestSchema } from '@hunter-leads/shared';
import type { Lead, LeadCategory as SharedCategory, LeadStatus as SharedStatus } from '@hunter-leads/shared';
import { Router } from 'express';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { AppError } from '../middleware/error-handler.js';
import { generateProposal } from '../services/proposal-service.js';
import { reserveIntegrationUsage } from '../services/integration-quota.js';

export const proposalsRouter = Router();

const categories: Record<LeadCategory, SharedCategory> = {
  ACTIVE_PRESENCE: 'active_presence',
  GOLDEN_OPPORTUNITY: 'golden_opportunity',
  TO_CONTACT: 'to_contact',
};
const statuses: Record<LeadStatus, SharedStatus> = {
  NEW: 'new',
  SELECTED: 'selected',
  AUDITED: 'audited',
  PROPOSAL_READY: 'proposal_ready',
  CONTACTED: 'contacted',
  REPLIED: 'replied',
  WON: 'won',
  DISMISSED: 'dismissed',
};

proposalsRouter.post('/', async (request, response, next) => {
  try {
    const input = createProposalRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const [databaseLead, profile] = await Promise.all([
      prisma.lead.findUnique({
        where: { id_workspaceId: { id: input.lead.id, workspaceId: workspace.id } },
      }),
      prisma.consultantProfile.findUnique({
        where: {
          membershipId_workspaceId: {
            membershipId: workspace.membershipId,
            workspaceId: workspace.id,
          },
        },
      }),
    ]);

    if (!databaseLead || !profile) {
      throw new AppError(
        'No existe el lead o el perfil profesional en este espacio.',
        404,
        'PROPOSAL_CONTEXT_NOT_FOUND',
      );
    }
    if (input.audit) {
      throw new AppError(
        'Guarda una auditoría verificable antes de usarla en una propuesta.',
        409,
        'PERSISTED_AUDIT_REQUIRED',
      );
    }

    const lead: Lead = {
      id: databaseLead.id,
      name: databaseLead.name,
      category: categories[databaseLead.category],
      address: databaseLead.address,
      rating: Number(databaseLead.rating),
      reviewCount: databaseLead.reviewCount,
      ...(databaseLead.phone ? { phone: databaseLead.phone } : {}),
      ...(databaseLead.website ? { website: databaseLead.website } : {}),
      status: statuses[databaseLead.status],
    };

    await reserveIntegrationUsage(workspace.id, 'proposal_generation');
    const proposal = await generateProposal({
      lead,
      consultant: {
        displayName: profile.displayName,
        brandName: profile.brandName,
        email: profile.contactEmail,
        specialties: profile.specialties,
        experience: profile.experience,
      },
    });
    response.status(201).json(proposal);
  } catch (error) {
    next(error);
  }
});
