import type { ProposalResult } from '@hunter-leads/shared';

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
