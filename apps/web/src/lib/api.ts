import type {
  Audit,
  AuditAssumptions,
  ConsultantProfile,
  CreateAuditRequest,
  Lead,
  LeadInteraction,
  OnboardingRequest,
  SearchLeadsRequest,
  SearchLeadsResponse,
  UpdateLeadRequest,
  Viewer,
} from '@hunter-leads/shared';
import {
  auditSchema,
  consultantProfileSchema,
  leadInteractionsResponseSchema,
  leadSchema,
  listAuditsResponseSchema,
  listLeadsResponseSchema,
  searchLeadsResponseSchema,
  viewerSchema,
} from '@hunter-leads/shared';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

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

async function request(path: string, init: RequestInit = {}): Promise<unknown> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 12_000);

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

export async function completeOnboarding(
  input: OnboardingRequest,
): Promise<Viewer> {
  return viewerSchema.parse(
    await request('/api/v1/account/onboarding', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  );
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

export async function searchLeads(
  input: SearchLeadsRequest,
): Promise<SearchLeadsResponse> {
  return searchLeadsResponseSchema.parse(
    await request('/api/v1/leads/search', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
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

export async function getAudit(auditId: string): Promise<Audit> {
  return auditSchema.parse(
    await request(`/api/v1/audits/${encodeURIComponent(auditId)}`),
  );
}

export async function runAudit(input: CreateAuditRequest): Promise<Audit> {
  return auditSchema.parse(
    await request('/api/v1/audits', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  );
}

export async function updateAuditOpportunity(
  auditId: string,
  assumptions: AuditAssumptions,
): Promise<Audit> {
  return auditSchema.parse(
    await request(
      `/api/v1/audits/${encodeURIComponent(auditId)}/opportunity`,
      {
        method: 'PATCH',
        body: JSON.stringify({ assumptions }),
      },
    ),
  );
}
