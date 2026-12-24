import type { LeadStatus } from '@hunter-leads/shared';

export const statusLabels: Record<LeadStatus, string> = {
  new: 'Datos listos',
  selected: 'Diagnóstico listo',
  audited: 'Diagnóstico listo',
  proposal_ready: 'Propuesta lista',
  contacted: 'Contactado',
  replied: 'Respondió',
  won: 'Ganado',
  dismissed: 'Descartado',
};

/** Estados que la persona marca a mano; los demás los pone el propio flujo. */
export const manualStatuses: LeadStatus[] = ['contacted', 'replied', 'won', 'dismissed'];

export function relativeTime(iso: string) {
  const seconds = Math.round((new Date(iso).getTime() - Date.now()) / 1_000);
  const format = new Intl.RelativeTimeFormat('es', { numeric: 'auto' });
  if (seconds > -60) return 'Ahora mismo';
  if (seconds > -3_600) return format.format(Math.round(seconds / 60), 'minute');
  if (seconds > -86_400) return format.format(Math.round(seconds / 3_600), 'hour');
  return format.format(Math.round(seconds / 86_400), 'day');
}

export const countryName = (code: string) =>
  new Intl.DisplayNames(['es'], { type: 'region' }).of(code) ?? code;

export const formatKm = (value: number) =>
  value.toLocaleString('es-ES', { maximumFractionDigits: 1, minimumFractionDigits: 1 });
