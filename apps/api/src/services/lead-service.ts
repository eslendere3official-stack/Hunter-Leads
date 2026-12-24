import { createHash, randomUUID } from 'node:crypto';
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
  SearchLeadsRequest,
  SearchLeadsResponse,
  UpdateLeadRequest,
} from '@hunter-leads/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';
import { reserveIntegrationUsage } from './integration-quota.js';

interface GooglePlace {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  rating?: number;
  userRatingCount?: number;
  nationalPhoneNumber?: string;
  internationalPhoneNumber?: string;
  websiteUri?: string;
}

interface GooglePlacesResponse {
  places?: GooglePlace[];
}

const demoBusinesses = [
  ['Clínica Dental Horizonte', 4.8, 186, true],
  ['Norte Studio Dental', 4.9, 94, false],
  ['Centro Odontológico Central', 4.6, 241, true],
  ['Sonrisa Local', 4.5, 128, true],
  ['Dental Prado', 4.8, 67, false],
  ['Smile Lab', 4.7, 153, true],
] as const;

const categoryToDatabase: Record<LeadCategory, DatabaseLeadCategory> = {
  active_presence: DatabaseLeadCategory.ACTIVE_PRESENCE,
  golden_opportunity: DatabaseLeadCategory.GOLDEN_OPPORTUNITY,
  to_contact: DatabaseLeadCategory.TO_CONTACT,
};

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

function stableDemoId(input: SearchLeadsRequest, index: number) {
  return createHash('sha256')
    .update(`${input.query}|${input.location}|${index}`.toLowerCase())
    .digest('hex')
    .slice(0, 24);
}

function demoSearch(input: SearchLeadsRequest): SearchLeadsResponse {
  const leads: Lead[] = demoBusinesses.map(
    ([fallbackName, rating, reviewCount, hasWebsite], index) => ({
      id: stableDemoId(input, index),
      name: index === 0 ? `${input.query} Horizonte` : fallbackName,
      category: hasWebsite
        ? index % 2 === 0
          ? 'active_presence'
          : 'to_contact'
        : 'golden_opportunity',
      address: `Calle ${12 + index * 7}, ${input.location}`,
      rating,
      reviewCount,
      phone: `+34 910 24 5${70 + index}`,
      ...(hasWebsite
        ? { website: `https://example.com/negocio-${index + 1}` }
        : {}),
      status: 'new',
    }),
  );

  return { leads, provider: 'demo', searchedAt: new Date().toISOString() };
}

function normalizePlace(place: GooglePlace, index: number): Lead {
  const website = place.websiteUri?.startsWith('http')
    ? place.websiteUri
    : undefined;
  // El formato internacional permite abrir WhatsApp en cualquier país.
  const phone = place.internationalPhoneNumber ?? place.nationalPhoneNumber;

  return {
    id: place.id ?? `google-${randomUUID()}`,
    name: place.displayName?.text ?? `Negocio local ${index + 1}`,
    category: website ? 'active_presence' : 'golden_opportunity',
    address: place.formattedAddress ?? 'Dirección no disponible',
    rating: Math.min(5, Math.max(0, place.rating ?? 0)),
    reviewCount: Math.max(0, place.userRatingCount ?? 0),
    ...(phone ? { phone } : {}),
    ...(website ? { website } : {}),
    status: 'new',
  };
}

function serializeLead(lead: DatabaseLead): Lead {
  return {
    id: lead.id,
    name: lead.name,
    category: categoryFromDatabase[lead.category],
    address: lead.address,
    rating: Number(lead.rating),
    reviewCount: lead.reviewCount,
    ...(lead.phone ? { phone: lead.phone } : {}),
    ...(lead.website ? { website: lead.website } : {}),
    status: statusFromDatabase[lead.status],
    createdAt: lead.createdAt.toISOString(),
    updatedAt: lead.updatedAt.toISOString(),
  };
}

async function discoverLeads(
  input: SearchLeadsRequest,
): Promise<SearchLeadsResponse> {
  if (env.INTEGRATIONS_MODE !== 'live') return demoSearch(input);
  if (!env.GOOGLE_MAPS_API_KEY) {
    throw new AppError(
      'Falta configurar GOOGLE_MAPS_API_KEY para buscar negocios.',
      503,
      'PLACES_NOT_CONFIGURED',
    );
  }

  const response = await fetch(
    'https://places.googleapis.com/v1/places:searchText',
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': env.GOOGLE_MAPS_API_KEY,
        'X-Goog-FieldMask': [
          'places.id',
          'places.displayName',
          'places.formattedAddress',
          'places.rating',
          'places.userRatingCount',
          'places.nationalPhoneNumber',
          'places.internationalPhoneNumber',
          'places.websiteUri',
        ].join(','),
      },
      body: JSON.stringify({
        textQuery: `${input.query} en ${input.location}`,
        languageCode: 'es',
        maxResultCount: 20,
      }),
      signal: AbortSignal.timeout(env.EXTERNAL_REQUEST_TIMEOUT_MS),
    },
  );

  if (!response.ok) {
    throw new AppError(
      'No se pudo completar la búsqueda con Google Places.',
      502,
      'PLACES_PROVIDER_ERROR',
      {
        cause: new Error(
          `Google Places ${response.status}: ${(await response.text()).slice(0, 500)}`,
        ),
      },
    );
  }

  const payload = (await response.json()) as GooglePlacesResponse;
  return {
    leads: (payload.places ?? []).map(normalizePlace),
    provider: 'google_places',
    searchedAt: new Date().toISOString(),
  };
}

export async function searchAndPersistLeads(
  input: SearchLeadsRequest,
  workspaceId: string,
): Promise<SearchLeadsResponse> {
  await reserveIntegrationUsage(workspaceId, 'lead_search');
  const discovered = await discoverLeads(input);
  const persisted = await prisma.$transaction(async (transaction) => {
    const leads = await Promise.all(
      discovered.leads.map((lead) =>
        transaction.lead.upsert({
          where: {
            workspaceId_externalProvider_externalId: {
              workspaceId,
              externalProvider: discovered.provider,
              externalId: lead.id,
            },
          },
          create: {
            workspaceId,
            externalProvider: discovered.provider,
            externalId: lead.id,
            name: lead.name,
            category: categoryToDatabase[lead.category],
            status: statusToDatabase[lead.status],
            address: lead.address,
            phone: lead.phone,
            website: lead.website,
            rating: lead.rating,
            reviewCount: lead.reviewCount,
            sourceData: {
              query: input.query,
              location: input.location,
              provider: discovered.provider,
            },
          },
          update: {
            name: lead.name,
            category: categoryToDatabase[lead.category],
            address: lead.address,
            phone: lead.phone,
            website: lead.website,
            rating: lead.rating,
            reviewCount: lead.reviewCount,
          },
        }),
      ),
    );

    await transaction.searchRun.create({
      data: {
        workspaceId,
        query: input.query,
        location: input.location,
        provider: discovered.provider,
        resultCount: leads.length,
      },
    });
    return leads;
  });

  return { ...discovered, leads: persisted.map(serializeLead) };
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
    const lead = input.status
      ? await transaction.lead.update({
          where: { id_workspaceId: { id: leadId, workspaceId } },
          data: { status: statusToDatabase[input.status] },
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
