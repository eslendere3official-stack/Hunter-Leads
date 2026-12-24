import { useState, type FormEvent } from 'react';
import { ChevronDown, NotebookPen } from 'lucide-react';
import type { Lead, LeadInteraction, LeadStatus, UpdateLeadRequest } from '@hunter-leads/shared';
import { getLeadInteractions } from '../lib/api';
import { manualStatuses, relativeTime, statusLabels } from '../lib/labels';

const interactionLabels: Record<LeadInteraction['type'], string> = {
  note: 'Nota',
  email: 'Enviado por correo',
  whatsapp: 'Enviado por WhatsApp',
  call: 'Llamada',
  status_change: 'Cambio de estado',
};

interface FollowUpProps {
  lead: Lead;
  onUpdate: (input: UpdateLeadRequest) => Promise<void>;
}

export function FollowUp({ lead, onUpdate }: FollowUpProps) {
  const [entries, setEntries] = useState<LeadInteraction[]>([]);
  const [error, setError] = useState('');

  const load = async () => {
    try {
      setEntries(
        (await getLeadInteractions(lead.id)).filter((entry) => entry.type !== 'status_change'),
      );
    } catch {
      setError('No pudimos cargar tus notas.');
    }
  };
  const update = async (input: UpdateLeadRequest) => {
    setError('');
    try {
      await onUpdate(input);
      return true;
    } catch {
      setError('No pudimos guardar el cambio. Inténtalo de nuevo.');
      return false;
    }
  };
  const addNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const note = String(new FormData(form).get('note') ?? '').trim();
    if (note.length < 2) return;
    if (await update({ note })) {
      form.reset();
      await load();
    }
  };

  return (
    <section className="folded">
      <details onToggle={(event) => event.currentTarget.open && void load()}>
        <summary className="step">
          <NotebookPen aria-hidden size={18} />
          <span>
            <b>Seguimiento</b>
            <small>{statusLabels[lead.status]}</small>
          </span>
          <ChevronDown aria-hidden size={18} />
        </summary>
        <div className="chips">
          {manualStatuses.map((status: LeadStatus) => (
            <button
              aria-pressed={lead.status === status}
              className="chip"
              key={status}
              onClick={() => void update({ status })}
              type="button"
            >
              {statusLabels[status]}
            </button>
          ))}
        </div>
        <form className="inline-form" onSubmit={(event) => void addNote(event)}>
          <input aria-label="Nueva nota" maxLength={2_000} name="note" placeholder="Añade una nota" />
          <button className="ghost" type="submit">Guardar</button>
        </form>
        {error ? <p className="step-error" role="alert">{error}</p> : null}
        <ul className="notes">
          {entries.map((entry) => (
            <li key={entry.id}>
              {entry.body}
              <small>{interactionLabels[entry.type]}, {relativeTime(entry.createdAt).toLowerCase()}</small>
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}
