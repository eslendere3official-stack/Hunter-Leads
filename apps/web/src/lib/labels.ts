import type { LeadCategory, LeadStatus } from '@hunter-leads/shared';

export const categoryLabels: Record<LeadCategory, string> = {
  active_presence: 'Presencia activa',
  golden_opportunity: 'Oportunidad de oro',
  to_contact: 'Por contactar',
};

export const statusLabels: Record<LeadStatus, string> = {
  new: 'Nuevo',
  selected: 'Seleccionado',
  audited: 'Auditado',
  proposal_ready: 'Propuesta lista',
  contacted: 'Contactado',
  replied: 'Respondió',
  won: 'Ganado',
  dismissed: 'Descartado',
};

export function relativeTime(iso: string) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1_000);
  const format = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (seconds > -60) return 'Ahora mismo';
  if (seconds > -3_600) return format.format(Math.round(seconds / 60), 'minute');
  if (seconds > -86_400) return format.format(Math.round(seconds / 3_600), 'hour');
  return format.format(Math.round(seconds / 86_400), 'day');
}
