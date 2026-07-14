import { randomUUID } from 'node:crypto';
import type { AuditFinding, AuditResult, CreateAuditRequest } from '@hunter-leads/shared';
import { env } from '../config/env.js';
import { AppError } from '../middleware/error-handler.js';

interface LighthouseCategory {
  score?: number | null;
}

interface LighthouseAudit {
  score?: number | null;
  displayValue?: string;
}

interface PageSpeedResponse {
  lighthouseResult?: {
    categories?: Record<string, LighthouseCategory>;
    audits?: Record<string, LighthouseAudit>;
  };
}

function toScore(value: number | null | undefined, fallback: number) {
  return Math.round((value ?? fallback / 100) * 100);
}

function averageAuditScore(
  audits: Record<string, LighthouseAudit>,
  keys: string[],
  fallback: number,
) {
  const scores = keys
    .map((key) => audits[key]?.score)
    .filter((score): score is number => typeof score === 'number');

  if (scores.length === 0) return fallback;
  return Math.round(
    (scores.reduce((total, score) => total + score, 0) / scores.length) * 100,
  );
}

function createOpportunity(scores: AuditResult['scores']) {
  const monthlyVisits = 850;
  const averageTicket = 120;
  const currentConversionRate = 0.012;
  const averageScore =
    Object.values(scores).reduce((sum, score) => sum + score, 0) / 4;
  const recoverableConversionRate = Number(
    (currentConversionRate * ((100 - averageScore) / 100)).toFixed(3),
  );
  const expected = Math.round(
    (monthlyVisits * averageTicket * recoverableConversionRate) / 10,
  ) * 10;

  return {
    currency: 'EUR' as const,
    low: Math.round((expected * 0.55) / 10) * 10,
    expected,
    high: Math.round((expected * 1.7) / 10) * 10,
    assumptions: {
      monthlyVisits,
      averageTicket,
      currentConversionRate,
      recoverableConversionRate,
    },
    disclaimer:
      'Estimación orientativa basada en supuestos editables; no representa una pérdida financiera confirmada.',
  };
}

function createFindings(
  scores: AuditResult['scores'],
  audits?: Record<string, LighthouseAudit>,
): AuditFinding[] {
  const lcp = audits?.['largest-contentful-paint']?.displayValue;
  return [
    {
      id: 'performance',
      severity: scores.performance < 55 ? 'critical' : 'warning',
      title: 'Carga inicial mejorable',
      description: lcp
        ? `El contenido principal tarda ${lcp}. Conviene optimizar imágenes, fuentes y recursos críticos.`
        : 'Los recursos críticos retrasan el contenido visible, especialmente en conexiones móviles.',
    },
    {
      id: 'mobile',
      severity: scores.mobile < 65 ? 'warning' : 'passed',
      title: 'Experiencia móvil',
      description:
        scores.mobile < 65
          ? 'Algunos elementos táctiles, textos o anchos de contenido dificultan la navegación móvil.'
          : 'Las principales señales de usabilidad móvil obtienen un resultado favorable.',
    },
    {
      id: 'conversion',
      severity: scores.conversion < 60 ? 'opportunity' : 'passed',
      title: 'Camino hacia el contacto',
      description:
        'La puntuación combina señales técnicas de botones, enlaces, formularios y claridad semántica; requiere revisión humana antes de usarla comercialmente.',
    },
  ];
}

function demoAudit(input: CreateAuditRequest): AuditResult {
  const scores = { performance: 42, mobile: 58, seo: 71, conversion: 36 };
  return {
    id: randomUUID(),
    ...(input.leadId ? { leadId: input.leadId } : {}),
    website: input.website,
    createdAt: new Date().toISOString(),
    source: 'demo',
    scores,
    findings: createFindings(scores),
    opportunity: createOpportunity(scores),
  };
}

export async function auditWebsite(
  input: CreateAuditRequest,
): Promise<AuditResult> {
  if (
    env.INTEGRATIONS_MODE !== 'live' ||
    !env.PAGESPEED_API_KEY
  ) {
    return demoAudit(input);
  }

  const url = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  url.searchParams.set('url', input.website);
  url.searchParams.set('strategy', 'mobile');
  url.searchParams.set('key', env.PAGESPEED_API_KEY);
  for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) {
    url.searchParams.append('category', category);
  }

  const response = await fetch(url, {
    signal: AbortSignal.timeout(env.EXTERNAL_REQUEST_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new AppError(
      'No se pudo completar la auditoría con PageSpeed Insights.',
      502,
      'PAGESPEED_PROVIDER_ERROR',
    );
  }

  const payload = (await response.json()) as PageSpeedResponse;
  const categories = payload.lighthouseResult?.categories ?? {};
  const audits = payload.lighthouseResult?.audits ?? {};
  const scores = {
    performance: toScore(categories.performance?.score, 50),
    mobile: averageAuditScore(
      audits,
      ['viewport', 'font-size', 'tap-targets', 'content-width'],
      60,
    ),
    seo: toScore(categories.seo?.score, 65),
    conversion: averageAuditScore(
      audits,
      ['tap-targets', 'link-name', 'label', 'button-name'],
      55,
    ),
  };

  return {
    id: randomUUID(),
    ...(input.leadId ? { leadId: input.leadId } : {}),
    website: input.website,
    createdAt: new Date().toISOString(),
    source: 'pagespeed',
    scores,
    findings: createFindings(scores, audits),
    opportunity: createOpportunity(scores),
  };
}
