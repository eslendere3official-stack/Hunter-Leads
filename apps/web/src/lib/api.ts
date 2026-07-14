import type {
  CreateAuditRequest,
  Lead,
  SearchLeadsRequest,
  SearchLeadsResponse,
} from '@hunter-leads/shared';
import { auditResultSchema, searchLeadsResponseSchema } from '@hunter-leads/shared';
import { createDemoAudit, demoLeads } from '../data/demo';

const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

async function request(path: string, init: RequestInit): Promise<unknown> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4_000);

  try {
    const response = await fetch(`${API_URL}${path}`, {
      ...init,
      headers: {
        'Content-Type': 'application/json',
        ...init.headers,
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`La API respondió con estado ${response.status}.`);
    }

    return await response.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

function localSearch(input: SearchLeadsRequest): SearchLeadsResponse {
  const queryLabel = input.query.trim();
  const locationLabel = input.location.trim();

  return {
    leads: demoLeads.map((lead, index) => ({
      ...lead,
      id: `${lead.id}-${Date.now()}-${index}`,
      name: index === 0 ? `${queryLabel} Horizonte` : lead.name,
      address: lead.address.replace('Madrid', locationLabel),
    })),
    provider: 'demo',
    searchedAt: new Date().toISOString(),
  };
}

export async function searchLeads(
  input: SearchLeadsRequest,
): Promise<SearchLeadsResponse> {
  try {
    const payload = await request('/api/v1/leads/search', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return searchLeadsResponseSchema.parse(payload);
  } catch {
    return localSearch(input);
  }
}

export async function runAudit(input: CreateAuditRequest, lead: Lead) {
  try {
    const payload = await request('/api/v1/audits', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return auditResultSchema.parse(payload);
  } catch {
    return createDemoAudit(lead);
  }
}
