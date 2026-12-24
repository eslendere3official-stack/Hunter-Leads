import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import type { Lead, Proposal, ProposalChannel, ProposalContent } from '@hunter-leads/shared';
import { mailtoLink, whatsappLink } from '../lib/proposal-links';

interface ProposalEditorProps {
  lead: Lead;
  proposal: Proposal;
  onSave: (content: ProposalContent) => Promise<void>;
  onSent: (channel: ProposalChannel) => Promise<void>;
  onRewrite: () => void;
  onNext: () => void;
}

type Draft = Pick<ProposalContent, 'subject' | 'email' | 'whatsapp'>;

export function ProposalEditor({ lead, proposal, onSave, onSent, onRewrite, onNext }: ProposalEditorProps) {
  const [draft, setDraft] = useState<Draft>({
    subject: proposal.subject,
    email: proposal.email,
    whatsapp: proposal.whatsapp,
  });
  const [channel, setChannel] = useState<ProposalChannel>(
    proposal.sentChannel ?? (!lead.phone && lead.email ? 'email' : 'whatsapp'),
  );
  const [reviewing, setReviewing] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  // Los cambios se guardan solos: al dejar de escribir y al cerrar la ficha.
  const pending = useRef<Draft>(undefined);
  const latest = useRef({ onSave, proposal });
  latest.current = { onSave, proposal };
  const flush = useCallback(async () => {
    const changes = pending.current;
    if (!changes) return true;
    pending.current = undefined;
    const { subject, executiveSummary, deliverables, estimatedPrice, email, whatsapp } =
      latest.current.proposal;
    try {
      await latest.current.onSave({
        subject: changes.subject.trim() || subject,
        executiveSummary,
        deliverables,
        estimatedPrice,
        email: changes.email.trim() || email,
        whatsapp: changes.whatsapp.trim() || whatsapp,
      });
      setNote('Cambios guardados');
      return true;
    } catch {
      pending.current ??= changes;
      setNote('No pudimos guardar tus cambios. Inténtalo de nuevo.');
      return false;
    }
  }, []);

  useEffect(() => {
    if (!pending.current) return;
    const timer = window.setTimeout(() => void flush(), 900);
    return () => window.clearTimeout(timer);
  }, [draft, flush]);
  useEffect(
    () => () => {
      void flush();
    },
    [flush],
  );

  const edit = (changes: Partial<Draft>) => {
    const next = { ...draft, ...changes };
    pending.current = next;
    setNote('');
    setDraft(next);
  };

  if (proposal.sentAt && !reviewing) {
    return (
      <section className="done new">
        <span className="ok"><Check aria-hidden size={24} /></span>
        <h3>Propuesta enviada</h3>
        <p className="muted">Queda guardada en tus negocios.</p>
        <button className="primary" onClick={onNext} type="button">Elegir otro negocio</button>
        <button className="ghost full" onClick={() => setReviewing(true)} type="button">Ver la propuesta</button>
      </section>
    );
  }

  const current = { ...proposal, ...draft };
  const recipient = channel === 'whatsapp' ? lead.phone : lead.email;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(
        channel === 'whatsapp' ? draft.whatsapp : `${draft.subject}\n\n${draft.email}`,
      );
      setNote('Mensaje copiado');
    } catch {
      setNote('Tu navegador no dejó copiar. Selecciona el texto y cópialo a mano.');
    }
  };
  const send = async () => {
    setSending(true);
    try {
      if (await flush()) {
        await onSent(channel);
        setReviewing(false);
      }
    } catch {
      setNote('No pudimos registrar el envío. Inténtalo de nuevo.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="new">
      <h3>Tu propuesta</h3>
      <div aria-label="Canal" className="seg spaced" role="group">
        {(['whatsapp', 'email'] as const).map((option) => (
          <button aria-pressed={channel === option} key={option} onClick={() => setChannel(option)} type="button">
            {option === 'whatsapp' ? 'WhatsApp' : 'Correo'}
          </button>
        ))}
      </div>
      {channel === 'email' ? (
        <input
          aria-label="Asunto"
          className="subject"
          maxLength={300}
          onChange={(event) => edit({ subject: event.target.value })}
          value={draft.subject}
        />
      ) : null}
      <textarea
        aria-label="Mensaje"
        maxLength={channel === 'email' ? 10_000 : 4_000}
        onChange={(event) => edit({ [channel]: event.target.value })}
        value={draft[channel]}
      />
      <p className="muted step-note" role="status">
        {note ||
          (recipient
            ? `Para ${recipient}`
            : channel === 'whatsapp'
              ? 'No consta su teléfono. Elige tú el contacto en WhatsApp o prueba otro canal.'
              : 'No consta su correo. Escríbelo tú o prueba otro canal.')}
      </p>
      <div className="acts">
        <button className="ghost" onClick={() => void copy()} type="button">
          <Copy aria-hidden size={18} /> Copiar
        </button>
        <a
          className="primary"
          href={channel === 'whatsapp' ? whatsappLink(current, lead) : mailtoLink(current, lead)}
          rel="noreferrer"
          target="_blank"
        >
          <ExternalLink aria-hidden size={18} /> {channel === 'whatsapp' ? 'Abrir WhatsApp' : 'Abrir correo'}
        </a>
      </div>
      {proposal.sentAt ? null : (
        <button className="ghost full" disabled={sending} onClick={() => void send()} type="button">
          <Check aria-hidden size={18} /> Ya la envié
        </button>
      )}
      <button className="link centered" onClick={onRewrite} type="button">
        Cambiar servicios, precios o tono
      </button>
    </section>
  );
}
