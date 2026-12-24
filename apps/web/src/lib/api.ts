import type {
  Audit,
  Business,
  City,
  ConsultantProfile,
  CreateAuditRequest,
  CreateProposalRequest,
  Lead,
  LeadInteraction,
  Proposal,
  ProposalChannel,
  ProposalContent,
  SearchBusinessesRequest,
  SearchBusinessesResponse,
  UpdateLeadRequest,
  Viewer,
} from '@hunter-leads/shared';
import {
  auditSchema,
  consultantProfileSchema,
  leadInteractionsResponseSchema,
  leadSchema,
  listAuditsResponseSchema,
  listCitiesResponseSchema,
  listLeadsResponseSchema,
  listProposalsResponseSchema,
  proposalSchema,
  searchBusinessesResponseSchema,
  viewerSchema,
} from '@hunter-leads/shared';
import { API_URL } from './api-url';

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request(
  path: string,
  init: RequestInit = {},
  timeoutMs = 15_000,
): Promise<unknown> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: controller.signal,
    });
    const payload = (await response.json().catch(() => null)) as
      | { error?: { message?: string; code?: string } }
      | null;

    if (!response.ok) {
      throw new ApiError(
        payload?.error?.message ?? `La API respondió con estado ${response.status}.`,
        response.status,
        payload?.error?.code,
      );
    }
    return payload;
  } finally {
    window.clearTimeout(timeout);
  }
}

export async function getAuthConfig() {
  const payload = (await request('/api/auth-config')) as {
    googleAuthEnabled?: boolean;
    passwordSignupEnabled?: boolean;
  };
  return {
    googleAuthEnabled: payload.googleAuthEnabled === true,
    passwordSignupEnabled: payload.passwordSignupEnabled === true,
  };
}

export async function getViewer(): Promise<Viewer> {
  return viewerSchema.parse(await request('/api/v1/account/me'));
}

export async function saveProfile(
  input: ConsultantProfile,
): Promise<ConsultantProfile> {
  return consultantProfileSchema.parse(
    await request('/api/v1/account/profile', {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  );
}

export async function listLeads(): Promise<Lead[]> {
  return listLeadsResponseSchema.parse(await request('/api/v1/leads')).leads;
}

export async function findCities(query: string): Promise<City[]> {
  return listCitiesResponseSchema.parse(
    await request(`/api/v1/cities?q=${encodeURIComponent(query)}`),
  ).cities;
}

export async function searchBusinesses(
  input: SearchBusinessesRequest,
): Promise<SearchBusinessesResponse> {
  return searchBusinessesResponseSchema.parse(
    await request(
      '/api/v1/businesses/search',
      { method: 'POST', body: JSON.stringify(input) },
      60_000,
    ),
  );
}

export async function saveBusinessContact(business: Business): Promise<Lead> {
  const { id, lat, lng } = business;
  return leadSchema.parse(
    await request(
      '/api/v1/businesses/contact',
      { method: 'POST', body: JSON.stringify({ id, lat, lng }) },
      60_000,
    ),
  );
}

export async function updateLead(
  leadId: string,
  input: UpdateLeadRequest,
): Promise<Lead> {
  return leadSchema.parse(
    await request(`/api/v1/leads/${encodeURIComponent(leadId)}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  );
}

export async function getLeadInteractions(
  leadId: string,
): Promise<LeadInteraction[]> {
  return leadInteractionsResponseSchema.parse(
    await request(
      `/api/v1/leads/${encodeURIComponent(leadId)}/interactions`,
    ),
  ).interactions;
}

export async function listAudits(leadId?: string): Promise<Audit[]> {
  const query = leadId ? `?leadId=${encodeURIComponent(leadId)}` : '';
  return listAuditsResponseSchema.parse(
    await request(`/api/v1/audits${query}`),
  ).audits;
}

export async function runAudit(input: CreateAuditRequest): Promise<Audit> {
  return auditSchema.parse(
    await request('/api/v1/audits', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  );
}

export async function listProposals(): Promise<Proposal[]> {
  return listProposalsResponseSchema.parse(await request('/api/v1/proposals'))
    .proposals;
}

export async function createProposal(
  input: CreateProposalRequest,
): Promise<Proposal> {
  return proposalSchema.parse(
    await request(
      '/api/v1/proposals',
      { method: 'POST', body: JSON.stringify(input) },
      60_000,
    ),
  );
}

export async function updateProposal(
  proposalId: string,
  content: ProposalContent,
): Promise<Proposal> {
  return proposalSchema.parse(
    await request(`/api/v1/proposals/${encodeURIComponent(proposalId)}`, {
      method: 'PATCH',
      body: JSON.stringify(content),
    }),
  );
}

export async function markProposalSent(
  proposalId: string,
  channel: ProposalChannel,
): Promise<Proposal> {
  return proposalSchema.parse(
    await request(`/api/v1/proposals/${encodeURIComponent(proposalId)}/sent`, {
      method: 'POST',
      body: JSON.stringify({ channel }),
    }),
  );
}
