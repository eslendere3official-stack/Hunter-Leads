import type { Lead } from '@hunter-leads/shared';
import { categoryLabels, statusLabels } from './labels';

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
    lead.website ?? '',
    lead.rating,
    lead.reviewCount,
    categoryLabels[lead.category],
    statusLabels[lead.status],
  ]);
  return [
    ['Negocio', 'Dirección', 'Teléfono', 'Web', 'Valoración', 'Reseñas', 'Categoría', 'Estado'],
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
