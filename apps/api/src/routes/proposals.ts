import {
  AuditSource,
  AuditStatus,
  GenerationSource,
  InteractionType,
  LeadStatus,
  prisma,
} from '@hunter-leads/database';
import type { Proposal as DatabaseProposal } from '@hunter-leads/database';
import {
  createProposalRequestSchema,
  businessKindSchema,
  diagnose,
  markProposalSentRequestSchema,
  proposalSchema,
  skillSchema,
  updateProposalRequestSchema,
} from '@hunter-leads/shared';
import type { Proposal, ProposalContent } from '@hunter-leads/shared';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';
import { getWorkspaceContext } from '../middleware/auth-context.js';
import { AppError } from '../middleware/error-handler.js';
import { serializeAudit } from '../services/audit-records.js';
import {
  markIntegrationUsage,
  reserveIntegrationUsage,
} from '../services/integration-quota.js';
import { generateProposal } from '../services/proposal-service.js';

export const proposalsRouter = Router();

function serializeProposal(proposal: DatabaseProposal): Proposal {
  return proposalSchema.parse({
    id: proposal.id,
    leadId: proposal.leadId,
    auditId: proposal.auditId,
    source: proposal.source === GenerationSource.GEMINI ? 'gemini' : 'demo',
    subject: proposal.subject,
    executiveSummary: proposal.executiveSummary,
    deliverables: proposal.deliverables,
    estimatedPrice: {
      currency: proposal.currency,
      from: Number(proposal.priceFrom),
      to: Number(proposal.priceTo),
    },
    email: proposal.emailCopy,
    whatsapp: proposal.whatsappCopy,
    sentAt: proposal.sentAt?.toISOString() ?? null,
    sentChannel: proposal.sentChannel?.toLowerCase() ?? null,
    createdAt: proposal.createdAt.toISOString(),
    updatedAt: proposal.updatedAt.toISOString(),
  });
}

function contentColumns(content: ProposalContent) {
  return {
    subject: content.subject,
    executiveSummary: content.executiveSummary,
    deliverables: content.deliverables,
    priceFrom: content.estimatedPrice.from,
    priceTo: content.estimatedPrice.to,
    currency: content.estimatedPrice.currency,
    emailCopy: content.email,
    whatsappCopy: content.whatsapp,
  };
}

function notFound() {
  return new AppError('La propuesta no existe.', 404, 'PROPOSAL_NOT_FOUND');
}

proposalsRouter.get('/', async (_request, response, next) => {
  try {
    const workspace = getWorkspaceContext(response);
    const proposals = await prisma.proposal.findMany({
      where: { workspaceId: workspace.id },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    response.json({ proposals: proposals.map(serializeProposal) });
  } catch (error) {
    next(error);
  }
});

proposalsRouter.post('/', async (request, response, next) => {
  try {
    const { leadId, services, tone } = createProposalRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const [lead, profile, latestAudit] = await Promise.all([
      prisma.lead.findUnique({
        where: { id_workspaceId: { id: leadId, workspaceId: workspace.id } },
      }),
      prisma.consultantProfile.findUnique({
        where: {
          membershipId_workspaceId: {
            membershipId: workspace.membershipId,
            workspaceId: workspace.id,
          },
        },
      }),
      prisma.audit.findFirst({
        where: {
          workspaceId: workspace.id,
          leadId,
          status: AuditStatus.COMPLETED,
          // Una medición simulada nunca debe respaldar una propuesta real.
          ...(env.INTEGRATIONS_MODE === 'live'
            ? { source: AuditSource.PAGESPEED }
            : {}),
        },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    if (!lead) {
      throw new AppError(
        'El negocio no existe en este espacio.',
        404,
        'PROPOSAL_CONTEXT_NOT_FOUND',
      );
    }

    const audit = latestAudit ? serializeAudit(latestAudit) : undefined;
    const kind = businessKindSchema.catch('shop').parse(lead.kind);
    const { opportunities } = diagnose(
      {
        kind,
        website: lead.website ?? undefined,
        phone: lead.phone ?? undefined,
        socials: lead.socials,
      },
      audit,
    );
    const chosen = services.map(({ id, price }) => {
      const opportunity = opportunities.find((item) => item.id === id);
      if (!opportunity) {
        throw new AppError(
          'El diagnóstico cambió. Vuelve a elegir los servicios.',
          409,
          'SERVICES_OUTDATED',
        );
      }
      return { title: opportunity.title, why: opportunity.why, price };
    });
    const usage = await reserveIntegrationUsage(
      workspace.id,
      'proposal_generation',
    );
    let generated;
    try {
      generated = await generateProposal({
        lead: {
          name: lead.name,
          kind,
          country: lead.country ?? undefined,
          hasWebsite: Boolean(lead.website),
        },
        services: chosen,
        tone,
        ...(audit?.scores ? { scores: audit.scores } : {}),
        ...(profile
          ? {
              consultant: {
                displayName: profile.displayName,
                skills: z.array(skillSchema).catch([]).parse(profile.skills),
                sectors: z.array(businessKindSchema).catch([]).parse(profile.sectors),
                experience: profile.experience,
              },
            }
          : {}),
      });
    } catch (error) {
      await markIntegrationUsage(workspace.id, usage?.id, 'failed');
      throw error;
    }

    const proposal = await prisma.$transaction(async (transaction) => {
      const created = await transaction.proposal.create({
        data: {
          workspaceId: workspace.id,
          leadId: lead.id,
          auditId: audit?.id,
          source:
            generated.source === 'gemini'
              ? GenerationSource.GEMINI
              : GenerationSource.DEMO,
          ...contentColumns(generated.content),
        },
      });
      await transaction.lead.updateMany({
        where: {
          id: lead.id,
          workspaceId: workspace.id,
          status: {
            in: [LeadStatus.NEW, LeadStatus.SELECTED, LeadStatus.AUDITED],
          },
        },
        data: { status: LeadStatus.PROPOSAL_READY },
      });
      await markIntegrationUsage(
        workspace.id,
        usage?.id,
        'completed',
        { proposalId: created.id },
        transaction,
      );
      return created;
    });
    response.status(201).json(serializeProposal(proposal));
  } catch (error) {
    next(error);
  }
});

proposalsRouter.patch('/:proposalId', async (request, response, next) => {
  try {
    const content = updateProposalRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const where = { id: request.params.proposalId, workspaceId: workspace.id };
    const updated = await prisma.proposal.updateMany({
      where,
      data: contentColumns(content),
    });
    if (updated.count === 0) throw notFound();
    response.json(
      serializeProposal(await prisma.proposal.findFirstOrThrow({ where })),
    );
  } catch (error) {
    next(error);
  }
});

proposalsRouter.post('/:proposalId/sent', async (request, response, next) => {
  try {
    const { channel } = markProposalSentRequestSchema.parse(request.body);
    const workspace = getWorkspaceContext(response);
    const type =
      channel === 'email' ? InteractionType.EMAIL : InteractionType.WHATSAPP;
    const where = { id: request.params.proposalId, workspaceId: workspace.id };

    const proposal = await prisma.$transaction(async (transaction) => {
      const updated = await transaction.proposal.updateMany({
        where,
        data: { sentAt: new Date(), sentChannel: type },
      });
      if (updated.count === 0) throw notFound();
      const saved = await transaction.proposal.findFirstOrThrow({ where });
      await transaction.interaction.create({
        data: {
          workspaceId: workspace.id,
          leadId: saved.leadId,
          membershipId: workspace.membershipId,
          type,
          body: saved.subject,
          metadata: { proposalId: saved.id },
        },
      });
      await transaction.lead.updateMany({
        where: {
          id: saved.leadId,
          workspaceId: workspace.id,
          status: {
            in: [
              LeadStatus.NEW,
              LeadStatus.SELECTED,
              LeadStatus.AUDITED,
              LeadStatus.PROPOSAL_READY,
            ],
          },
        },
        data: { status: LeadStatus.CONTACTED },
      });
      return saved;
    });
    response.json(serializeProposal(proposal));
  } catch (error) {
    next(error);
  }
});
