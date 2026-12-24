import { createHash } from 'node:crypto';
import type { Prisma } from '@hunter-leads/database';
import {
  calculateOpportunity,
  type AuditAssumptions,
  type AuditFinding,
  type AuditScoreSet,
  type AuditStrategyScores,
  type OpportunityEstimate,
} from '@hunter-leads/shared';
import { workerEnv } from './config.js';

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
    fetchTime?: string;
    lighthouseVersion?: string;
    requestedUrl?: string;
    finalUrl?: string;
  };
}

interface StrategyAnalysis {
  categories: AuditStrategyScores['mobile'];
  audits: Record<string, LighthouseAudit>;
  metadata: Record<string, string | undefined>;
}

export interface AuditExecutionResult {
  source: 'demo' | 'pagespeed';
  scores: AuditScoreSet;
  strategies: AuditStrategyScores;
  findings: AuditFinding[];
  opportunity: OpportunityEstimate;
  rawProviderData: Prisma.InputJsonObject;
}

// Identificadores vigentes en Lighthouse 13; font-size y tap-targets ya no existen.
const mobileSignalKeys = ['viewport-insight', 'meta-viewport', 'target-size'];
const conversionSignalKeys = ['target-size', 'link-name', 'label', 'button-name'];

function score(category: LighthouseCategory | undefined, name: string) {
  // Sin medición no hay puntuación: es preferible fallar a inventar un valor.
  if (typeof category?.score !== 'number') {
    throw new Error(`PageSpeed no pudo medir la categoría ${name}.`);
  }
  return Math.min(100, Math.max(0, Math.round(category.score * 100)));
}

function averageAuditScore(
  audits: Record<string, LighthouseAudit>,
  keys: string[],
  fallback: number,
) {
  const values = keys
    .map((key) => audits[key]?.score)
    .filter((value): value is number => typeof value === 'number');
  if (values.length === 0) return fallback;
  return Math.round(
    (values.reduce((total, value) => total + value, 0) / values.length) * 100,
  );
}

function strategyScores(categories: Record<string, LighthouseCategory>) {
  return {
    performance: score(categories.performance, 'performance'),
    accessibility: score(categories.accessibility, 'accessibility'),
    bestPractices: score(categories['best-practices'], 'best-practices'),
    seo: score(categories.seo, 'seo'),
  };
}

function createFindings(
  scores: AuditScoreSet,
  strategies: AuditStrategyScores,
  audits?: Record<string, LighthouseAudit>,
): AuditFinding[] {
  const lcp = audits?.['largest-contentful-paint']?.displayValue;
  const mobileSignalCount = mobileSignalKeys.filter(
    (key) => typeof audits?.[key]?.score === 'number',
  ).length;
  const desktopGap = strategies.desktop.performance - strategies.mobile.performance;
  return [
    {
      id: 'performance',
      severity: scores.performance < 55 ? 'critical' : scores.performance < 75 ? 'warning' : 'passed',
      title: 'Carga móvil',
      description: lcp
        ? `El contenido principal tarda ${lcp}. Conviene revisar imágenes, fuentes y recursos críticos.`
        : 'La medición móvil identifica el margen de mejora de los recursos críticos.',
    },
    {
      id: 'mobile',
      severity:
        mobileSignalCount === 0
          ? 'opportunity'
          : scores.mobile < 65
            ? 'warning'
            : 'passed',
      title: 'Experiencia móvil',
      description:
        mobileSignalCount === 0
          ? 'PageSpeed no devolvió suficientes señales específicas de usabilidad móvil; esta dimensión requiere revisión manual.'
          : scores.mobile < 65
            ? `Se evaluaron ${mobileSignalCount} señales técnicas y algunas dificultan la navegación móvil.`
            : `Las ${mobileSignalCount} señales técnicas de usabilidad móvil disponibles son favorables.`,
    },
    {
      id: 'desktop-gap',
      severity: desktopGap >= 20 ? 'opportunity' : 'passed',
      title: 'Diferencia móvil y escritorio',
      description:
        desktopGap >= 20
          ? `El rendimiento de escritorio supera al móvil en ${desktopGap} puntos; la experiencia móvil merece prioridad.`
          : 'El rendimiento se mantiene relativamente consistente entre móvil y escritorio.',
    },
    {
      id: 'conversion',
      severity: scores.conversion < 60 ? 'opportunity' : 'passed',
      title: 'Señales del camino al contacto',
      description:
        'Esta heurística combina botones, enlaces, formularios y semántica. Requiere revisión humana y no mide conversiones reales.',
    },
  ];
}

function deterministicDemo(website: string, assumptions: AuditAssumptions): AuditExecutionResult {
  const seed = Number.parseInt(
    createHash('sha256').update(website).digest('hex').slice(0, 8),
    16,
  );
  const offset = (seed % 17) - 8;
  const scores = {
    performance: Math.min(100, Math.max(0, 48 + offset)),
    mobile: Math.min(100, Math.max(0, 61 + offset)),
    seo: Math.min(100, Math.max(0, 74 + offset)),
    conversion: Math.min(100, Math.max(0, 43 + offset)),
  };
  const strategies = {
    mobile: {
      performance: scores.performance,
      accessibility: Math.min(100, scores.mobile + 8),
      bestPractices: 72,
      seo: scores.seo,
    },
    desktop: {
      performance: Math.min(100, scores.performance + 24),
      accessibility: Math.min(100, scores.mobile + 12),
      bestPractices: 79,
      seo: Math.min(100, scores.seo + 4),
    },
  };
  return {
    source: 'demo',
    scores,
    strategies,
    findings: createFindings(scores, strategies),
    opportunity: calculateOpportunity(scores, assumptions),
    rawProviderData: { mode: 'demo', methodologyVersion: '1.0' },
  };
}

async function requestPageSpeed(
  website: string,
  strategy: 'mobile' | 'desktop',
): Promise<StrategyAnalysis> {
  const url = new URL('https://www.googleapis.com/pagespeedonline/v5/runPagespeed');
  url.searchParams.set('url', website);
  url.searchParams.set('strategy', strategy);
  url.searchParams.set('key', workerEnv.PAGESPEED_API_KEY!);
  for (const category of ['performance', 'accessibility', 'best-practices', 'seo']) {
    url.searchParams.append('category', category);
  }

  const response = await fetch(url, {
    signal: AbortSignal.timeout(workerEnv.PAGESPEED_TIMEOUT_MS),
  });
  if (!response.ok) {
    throw new Error(`PageSpeed respondió con estado ${response.status}.`);
  }
  const payload = (await response.json()) as PageSpeedResponse;
  const lighthouse = payload.lighthouseResult;
  if (!lighthouse?.categories) {
    throw new Error('PageSpeed no devolvió categorías Lighthouse válidas.');
  }
  return {
    categories: strategyScores(lighthouse.categories),
    audits: lighthouse.audits ?? {},
    metadata: {
      fetchTime: lighthouse.fetchTime,
      lighthouseVersion: lighthouse.lighthouseVersion,
      requestedUrl: lighthouse.requestedUrl,
      finalUrl: lighthouse.finalUrl,
    },
  };
}

export async function executeWebsiteAudit(
  website: string,
  assumptions: AuditAssumptions,
): Promise<AuditExecutionResult> {
  if (workerEnv.INTEGRATIONS_MODE !== 'live') {
    return deterministicDemo(website, assumptions);
  }
  if (!workerEnv.PAGESPEED_API_KEY) {
    throw new Error('Falta configurar PAGESPEED_API_KEY en el worker.');
  }

  const [mobile, desktop] = await Promise.all([
    requestPageSpeed(website, 'mobile'),
    requestPageSpeed(website, 'desktop'),
  ]);
  const scores = {
    performance: mobile.categories.performance,
    mobile: averageAuditScore(
      mobile.audits,
      mobileSignalKeys,
      mobile.categories.accessibility,
    ),
    seo: mobile.categories.seo,
    conversion: averageAuditScore(
      mobile.audits,
      conversionSignalKeys,
      mobile.categories.accessibility,
    ),
  };
  const strategies = {
    mobile: mobile.categories,
    desktop: desktop.categories,
  };
  return {
    source: 'pagespeed',
    scores,
    strategies,
    findings: createFindings(scores, strategies, mobile.audits),
    opportunity: calculateOpportunity(scores, assumptions),
    rawProviderData: {
      provider: 'pagespeed',
      mobile: {
        ...mobile.metadata,
        availableUsabilitySignals: mobileSignalKeys.filter(
          (key) => typeof mobile.audits[key]?.score === 'number',
        ),
      },
      desktop: desktop.metadata,
      methodologyVersion: '1.0',
    },
  };
}
