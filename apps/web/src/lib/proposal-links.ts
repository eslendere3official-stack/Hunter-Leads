import type { Lead, Proposal } from '@hunter-leads/shared';

export function mailtoLink(proposal: Proposal, lead: Lead) {
  return `mailto:${encodeURIComponent(lead.email ?? '')}?subject=${encodeURIComponent(proposal.subject)}&body=${encodeURIComponent(proposal.email)}`;
}

export function whatsappLink(proposal: Proposal, lead: Lead) {
  // wa.me exige prefijo de país; sin él, WhatsApp deja elegir el contacto.
  const phone = lead.phone?.startsWith('+') ? lead.phone.replace(/\D/g, '') : '';
  return `https://wa.me/${phone}?text=${encodeURIComponent(proposal.whatsapp)}`;
}
