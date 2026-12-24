import type { Lead, Proposal } from '@hunter-leads/shared';
import type { PinTone } from '../components/MapScene';

/** Pasos de la ficha: cada uno aparece cuando termina el anterior. */
export type Stage = 'intro' | 'contact' | 'diagnosis' | 'proposal';

export function leadStage(lead: Lead | undefined, proposal: Proposal | undefined): Stage {
  if (!lead) return 'intro';
  if (proposal) return 'proposal';
  return lead.status === 'new' ? 'contact' : 'diagnosis';
}

export function leadTone(lead: Lead): PinTone {
  if (lead.status === 'dismissed') return 'plain';
  if (['contacted', 'replied', 'won'].includes(lead.status)) return 'sent';
  return lead.website ? 'web' : 'noweb';
}
