import type { AuditResult, Lead, ProposalResult } from '@hunter-leads/shared';

export const demoLeads: Lead[] = [
  {
    id: 'demo-aurora',
    name: 'Clínica Dental Aurora',
    category: 'active_presence',
    address: 'C. de Alcalá, 124, Madrid',
    rating: 4.8,
    reviewCount: 186,
    phone: '+34 910 245 782',
    website: 'https://example.com/clinica-aurora',
    status: 'audited',
  },
  {
    id: 'demo-norte',
    name: 'Norte Studio Dental',
    category: 'golden_opportunity',
    address: 'C. de Bravo Murillo, 81, Madrid',
    rating: 4.9,
    reviewCount: 94,
    phone: '+34 914 682 190',
    status: 'new',
  },
  {
    id: 'demo-velazquez',
    name: 'Centro Odontológico Velázquez',
    category: 'to_contact',
    address: 'C. de Velázquez, 53, Madrid',
    rating: 4.6,
    reviewCount: 241,
    phone: '+34 915 772 404',
    website: 'https://example.com/velazquez',
    status: 'proposal_ready',
  },
  {
    id: 'demo-sonrisa',
    name: 'Sonrisa Chamberí',
    category: 'active_presence',
    address: 'C. de Santa Engracia, 96, Madrid',
    rating: 4.5,
    reviewCount: 128,
    phone: '+34 911 083 554',
    website: 'https://example.com/sonrisa',
    status: 'selected',
  },
  {
    id: 'demo-prado',
    name: 'Dental Prado',
    category: 'golden_opportunity',
    address: 'P.º del Prado, 34, Madrid',
    rating: 4.8,
    reviewCount: 67,
    phone: '+34 912 208 177',
    status: 'new',
  },
  {
    id: 'demo-castellana',
    name: 'Castellana Smile Lab',
    category: 'to_contact',
    address: 'P.º de la Castellana, 112, Madrid',
    rating: 4.7,
    reviewCount: 153,
    phone: '+34 914 415 882',
    website: 'https://example.com/castellana',
    status: 'contacted',
  },
];

const scoreByLead: Record<string, AuditResult['scores']> = {
  'demo-aurora': { performance: 42, mobile: 58, seo: 71, conversion: 36 },
  'demo-velazquez': { performance: 64, mobile: 72, seo: 83, conversion: 61 },
  'demo-sonrisa': { performance: 51, mobile: 63, seo: 69, conversion: 47 },
  'demo-castellana': { performance: 78, mobile: 81, seo: 86, conversion: 68 },
};

export function createDemoAudit(lead: Lead): AuditResult | undefined {
  if (!lead.website) return undefined;

  const scores = scoreByLead[lead.id] ?? {
    performance: 59,
    mobile: 66,
    seo: 73,
    conversion: 52,
  };

  return {
    id: `audit-${lead.id}`,
    leadId: lead.id,
    website: lead.website,
    createdAt: new Date().toISOString(),
    source: 'demo',
    scores,
    findings: [
      {
        id: 'finding-lcp',
        severity: scores.performance < 60 ? 'critical' : 'warning',
        title: 'Carga inicial demasiado lenta',
        description:
          'La imagen principal retrasa el contenido visible y puede provocar abandono en conexiones móviles.',
      },
      {
        id: 'finding-cta',
        severity: scores.conversion < 60 ? 'critical' : 'opportunity',
        title: 'Reserva poco visible',
        description:
          'La acción principal compite con otros elementos y no permanece accesible durante el recorrido.',
      },
      {
        id: 'finding-seo',
        severity: scores.seo < 75 ? 'warning' : 'passed',
        title: 'SEO local mejorable',
        description:
          'Faltan señales locales consistentes y contenido específico para los servicios de mayor intención.',
      },
    ],
    opportunity: {
      currency: 'EUR',
      low: 720,
      expected: 1380,
      high: 2460,
      assumptions: {
        monthlyVisits: 850,
        averageTicket: 120,
        currentConversionRate: 0.012,
        recoverableConversionRate: 0.009,
      },
      disclaimer:
        'Estimación orientativa basada en supuestos editables; no representa una pérdida financiera confirmada.',
    },
  };
}

export const demoProposal: ProposalResult = {
  id: 'proposal-demo-1',
  createdAt: new Date().toISOString(),
  source: 'demo',
  subject: 'Una mejora concreta para captar más pacientes desde móvil',
  executiveSummary:
    'La clínica cuenta con una reputación local excelente, pero su experiencia móvil dificulta que parte de esa demanda termine en una reserva.',
  deliverables: [
    'Optimización de velocidad y experiencia móvil',
    'Nuevo flujo de reserva con llamadas a la acción claras',
    'Mejoras de SEO local para servicios prioritarios',
  ],
  estimatedPrice: { currency: 'EUR', from: 1200, to: 1800 },
  email:
    'Hola equipo de Clínica Dental Aurora:\n\nHe revisado vuestra presencia digital y encontré tres mejoras concretas que podrían facilitar nuevas reservas desde móvil. Vuestra reputación local ya es excelente; el objetivo sería conseguir que la web esté al mismo nivel.\n\n¿Os parece si os comparto el diagnóstico en una llamada breve?',
  whatsapp:
    'Hola, soy Alex. He preparado una revisión breve de vuestra web y detecté varias mejoras para facilitar reservas desde móvil. ¿Puedo enviaros el diagnóstico?',
};
