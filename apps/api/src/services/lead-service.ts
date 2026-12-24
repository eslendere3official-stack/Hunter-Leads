import {
  InteractionType,
  LeadCategory as DatabaseLeadCategory,
  LeadStatus as DatabaseLeadStatus,
  prisma,
  type Lead as DatabaseLead,
} from '@hunter-leads/database';
import type {
  Lead,
  LeadCategory,
  LeadStatus,
  UpdateLeadRequest,
} from '@hunter-leads/shared';
import { businessKindSchema } from '@hunter-leads/shared';
import { AppError } from '../middleware/error-handler.js';

const categoryFromDatabase: Record<DatabaseLeadCategory, LeadCategory> = {
  ACTIVE_PRESENCE: 'active_presence',
  GOLDEN_OPPORTUNITY: 'golden_opportunity',
  TO_CONTACT: 'to_contact',
};

const statusToDatabase: Record<LeadStatus, DatabaseLeadStatus> = {
  new: DatabaseLeadStatus.NEW,
  selected: DatabaseLeadStatus.SELECTED,
  audited: DatabaseLeadStatus.AUDITED,
  proposal_ready: DatabaseLeadStatus.PROPOSAL_READY,
  contacted: DatabaseLeadStatus.CONTACTED,
  replied: DatabaseLeadStatus.REPLIED,
  won: DatabaseLeadStatus.WON,
  dismissed: DatabaseLeadStatus.DISMISSED,
};

const statusFromDatabase: Record<DatabaseLeadStatus, LeadStatus> = {
  NEW: 'new',
  SELECTED: 'selected',
  AUDITED: 'audited',
  PROPOSAL_READY: 'proposal_ready',
  CONTACTED: 'contacted',
  REPLIED: 'replied',
  WON: 'won',
  DISMISSED: 'dismissed',
};

export function serializeLead(lead: DatabaseLead): Lead {
  const kind = businessKindSchema.safeParse(lead.kind);
  return {
    id: lead.id,
    name: lead.name,
    category: categoryFromDatabase[lead.category],
    address: lead.address,
    rating: Number(lead.rating),
    reviewCount: lead.reviewCount,
    ...(lead.phone ? { phone: lead.phone } : {}),
    ...(lead.website ? { website: lead.website } : {}),
    ...(lead.email ? { email: lead.email } : {}),
    socials: lead.socials,
    ...(kind.success ? { kind: kind.data } : {}),
    ...(lead.latitude !== null && lead.longitude !== null
      ? { lat: lead.latitude, lng: lead.longitude }
      : {}),
    ...(lead.country ? { country: lead.country } : {}),
    externalId: lead.externalId,
    status: statusFromDatabase[lead.status],
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

export async function listLeads(workspaceId: string) {
  const leads = await prisma.lead.findMany({
    where: { workspaceId },
    orderBy: { updatedAt: 'desc' },
  });
  return leads.map(serializeLead);
}

export async function updateLead(
  workspaceId: string,
  membershipId: string,
  leadId: string,
  input: UpdateLeadRequest,
) {
  const current = await prisma.lead.findUnique({
    where: { id_workspaceId: { id: leadId, workspaceId } },
  });
  if (!current) {
    throw new AppError('El lead no existe.', 404, 'LEAD_NOT_FOUND');
  }

  const updated = await prisma.$transaction(async (transaction) => {
    const lead = input.status || input.website
      ? await transaction.lead.update({
          where: { id_workspaceId: { id: leadId, workspaceId } },
          data: {
            ...(input.status ? { status: statusToDatabase[input.status] } : {}),
            ...(input.website
              ? {
                  website: input.website,
                  category: DatabaseLeadCategory.ACTIVE_PRESENCE,
                }
              : {}),
          },
        })
      : current;

    if (input.status && current.status !== statusToDatabase[input.status]) {
      await transaction.interaction.create({
        data: {
          workspaceId,
          leadId,
          membershipId,
          type: InteractionType.STATUS_CHANGE,
          metadata: {
            from: statusFromDatabase[current.status],
            to: input.status,
          },
        },
      });
    }
    if (input.note) {
      await transaction.interaction.create({
        data: {
          workspaceId,
          leadId,
          membershipId,
          type: InteractionType.NOTE,
          body: input.note,
        },
      });
    }
    return lead;
  });

  return serializeLead(updated);
}

export async function listLeadInteractions(workspaceId: string, leadId: string) {
  const exists = await prisma.lead.findUnique({
    where: { id_workspaceId: { id: leadId, workspaceId } },
    select: { id: true },
  });
  if (!exists) {
    throw new AppError('El lead no existe.', 404, 'LEAD_NOT_FOUND');
  }

  const interactions = await prisma.interaction.findMany({
    where: { workspaceId, leadId },
    orderBy: { createdAt: 'desc' },
  });
  return interactions.map((interaction) => ({
    id: interaction.id,
    type: interaction.type.toLowerCase() as
      | 'note'
      | 'email'
      | 'whatsapp'
      | 'call'
      | 'status_change',
    body: interaction.body,
    createdAt: interaction.createdAt.toISOString(),
  }));
}
