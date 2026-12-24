import type { Lead } from '@hunter-leads/shared';
import { kindInfo } from '@hunter-leads/shared';
import { statusLabels } from './labels';

function cell(value: string | number) {
  const text = String(value);
  // Evita que Excel ejecute como fórmula datos procedentes de terceros.
  const isPhone = /^\+[\d ]+$/.test(text);
  const safe =
    typeof value === 'string' && /^[=+\-@\t\r]/.test(text) && !isPhone
      ? `'${text}`
      : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function leadsToCsv(leads: Lead[]) {
  const rows = leads.map((lead) => [
    lead.name,
    lead.address,
    lead.phone ?? '',
    lead.email ?? '',
    lead.website ?? '',
    lead.socials.join(' '),
    lead.kind ? kindInfo[lead.kind].singular : '',
    statusLabels[lead.status],
  ]);
  return [
    ['Negocio', 'Dirección', 'Teléfono', 'Correo', 'Web', 'Redes', 'Tipo', 'Estado'],
    ...rows,
  ]
    .map((row) => row.map(cell).join(','))
    .join('\r\n');
}

export function downloadCsv(filename: string, csv: string) {
  // El BOM hace que Excel reconozca los acentos.
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }),
  );
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
