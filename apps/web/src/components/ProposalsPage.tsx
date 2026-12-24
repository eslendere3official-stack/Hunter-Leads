import { useState, type FormEvent } from 'react';
import {
  Check,
  Copy,
  FileText,
  Mail,
  MessageCircle,
  Pencil,
  Sparkles,
  WandSparkles,
} from 'lucide-react';
import type {
  Lead,
  Proposal,
  ProposalChannel,
  ProposalContent,
} from '@hunter-leads/shared';
import { relativeTime } from '../lib/labels';
import { mailtoLink, whatsappLink } from '../lib/proposal-links';

interface ProposalsPageProps {
  leads: Lead[];
  proposals: Proposal[];
  selectedId?: string;
  generating: boolean;
  onSelect: (id: string) => void;
  onGenerate: (leadId: string) => Promise<void>;
  onSave: (id: string, content: ProposalContent) => Promise<void>;
  onSent: (id: string, channel: ProposalChannel) => Promise<void>;
  onNotice: (message: string) => void;
}

function ProposalEditor({
  proposal,
  onCancel,
  onSave,
}: {
  proposal: Proposal;
  onCancel: () => void;
  onSave: (content: ProposalContent) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const text = (name: string) => String(data.get(name) ?? '').trim();
    setSaving(true);
    try {
      await onSave({
        subject: text('subject'),
        executiveSummary: text('executiveSummary'),
        deliverables: text('deliverables')
          .split('\n')
          .map((item) => item.trim())
          .filter(Boolean),
        estimatedPrice: {
          currency: 'EUR',
          from: Number(text('from')),
          to: Number(text('to')),
        },
        email: text('email'),
        whatsapp: text('whatsapp'),
      });
      onCancel();
    } catch {
      // La página muestra el error; el formulario conserva los cambios.
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="profile-form" onSubmit={handleSubmit}>
      <div className="form-grid">
        <label className="form-field--wide"><span>Asunto</span><input defaultValue={proposal.subject} name="subject" required /></label>
        <label className="form-field--wide"><span>Resumen ejecutivo</span><textarea defaultValue={proposal.executiveSummary} name="executiveSummary" required rows={4} /></label>
        <label className="form-field--wide"><span>Entregables (uno por línea)</span><textarea defaultValue={proposal.deliverables.join('\n')} name="deliverables" required rows={4} /></label>
        <label><span>Precio desde (€)</span><input defaultValue={proposal.estimatedPrice.from} min="1" name="from" required step="any" type="number" /></label>
        <label><span>Precio hasta (€)</span><input defaultValue={proposal.estimatedPrice.to} min="1" name="to" required step="any" type="number" /></label>
        <label className="form-field--wide"><span>Email</span><textarea defaultValue={proposal.email} name="email" required rows={9} /></label>
        <label className="form-field--wide"><span>WhatsApp</span><textarea defaultValue={proposal.whatsapp} name="whatsapp" required rows={4} /></label>
      </div>
      <div className="editor-actions">
        <button className="secondary-button" onClick={onCancel} type="button">Cancelar</button>
        <button className="primary-button" disabled={saving} type="submit">
          <Check size={15} /> {saving ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </div>
    </form>
  );
}

export function ProposalsPage({
  leads,
  proposals,
  selectedId,
  generating,
  onSelect,
  onGenerate,
  onSave,
  onSent,
  onNotice,
}: ProposalsPageProps) {
  const [leadId, setLeadId] = useState('');
  const [editing, setEditing] = useState(false);
  const proposal =
    proposals.find((item) => item.id === selectedId) ?? proposals[0];
  const lead = leads.find((item) => item.id === proposal?.leadId);
  const leadName = (id: string) =>
    leads.find((item) => item.id === id)?.name ?? 'Lead';
  const sent = proposals.filter((item) => item.sentAt).length;

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onNotice('Texto copiado.');
    } catch {
      onNotice('El navegador no permitió copiar el texto.');
    }
  };

  return (
    <div className="page-stack">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Asistente comercial</span>
          <h1>Propuestas honestas, específicas y listas para enviar.</h1>
          <p>
            Se redactan con tu perfil y con la última auditoría del lead, si la
            tiene. Revísalas antes de enviarlas.
          </p>
        </div>
        <form
          className="proposal-generator"
          onSubmit={(event) => {
            event.preventDefault();
            setEditing(false);
            void onGenerate(leadId);
          }}
        >
          <select
            aria-label="Lead para la propuesta"
            onChange={(event) => setLeadId(event.target.value)}
            required
            value={leadId}
          >
            <option value="">Elige un lead…</option>
            {leads.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
          <button className="primary-button" disabled={generating} type="submit">
            <WandSparkles size={16} /> {generating ? 'Redactando…' : 'Generar propuesta'}
          </button>
        </form>
      </section>

      {!proposal ? (
        <section className="content-card empty-state">
          <FileText size={26} />
          <strong>Aún no hay propuestas</strong>
          <span>
            {leads.length
              ? 'Elige un lead y genera la primera.'
              : 'Busca negocios en Prospección para empezar.'}
          </span>
        </section>
      ) : (
        <section className="proposal-layout">
          <article className="content-card proposal-preview">
            <div className="proposal-preview__header">
              <div>
                <span className={`category-badge ${proposal.sentAt ? 'category-badge--contact' : 'category-badge--active'}`}>
                  {proposal.sentAt ? 'Enviada' : 'Borrador'}
                  {proposal.source === 'demo' ? ' · demostración' : ''}
                </span>
                <h2>{proposal.subject}</h2>
                <p>
                  Para {leadName(proposal.leadId)} · {relativeTime(proposal.createdAt)}
                  {proposal.auditId ? ' · Con auditoría' : ' · Sin auditoría'}
                </p>
              </div>
              {!editing ? (
                <button className="secondary-button" onClick={() => setEditing(true)} type="button">
                  <Pencil size={14} /> Editar
                </button>
              ) : null}
            </div>

            {editing ? (
              <ProposalEditor
                key={proposal.id}
                onCancel={() => setEditing(false)}
                onSave={(content) => onSave(proposal.id, content)}
                proposal={proposal}
              />
            ) : (
              <>
                <div className="proposal-body">
                  <span className="eyebrow">Resumen ejecutivo</span>
                  <p>{proposal.executiveSummary}</p>
                  <span className="eyebrow">Entregables recomendados</span>
                  <ul>
                    {proposal.deliverables.map((item, index) => (
                      <li key={`${index}-${item}`}><Check size={15} />{item}</li>
                    ))}
                  </ul>
                  <div className="price-range">
                    <span>Inversión orientativa</span>
                    <strong>
                      {proposal.estimatedPrice.from.toLocaleString('es-ES')} € –{' '}
                      {proposal.estimatedPrice.to.toLocaleString('es-ES')} €
                    </strong>
                  </div>
                  {(['email', 'whatsapp'] as const).map((channel) => (
                    <div className="proposal-copy" key={channel}>
                      <div>
                        <span className="eyebrow">{channel === 'email' ? 'Email' : 'WhatsApp'}</span>
                        <button className="text-button" onClick={() => void copy(proposal[channel])} type="button">
                          <Copy size={13} /> Copiar
                        </button>
                      </div>
                      <p>{proposal[channel]}</p>
                    </div>
                  ))}
                </div>
                <div className="proposal-actions">
                  <a className="secondary-button" href={mailtoLink(proposal)}>
                    <Mail size={15} /> Abrir en el correo
                  </a>
                  <a className="secondary-button" href={whatsappLink(proposal, lead)} rel="noreferrer" target="_blank">
                    <MessageCircle size={15} /> Abrir en WhatsApp
                  </a>
                  <span className="proposal-actions__sent">
                    {proposal.sentAt
                      ? `Enviada por ${proposal.sentChannel === 'email' ? 'email' : 'WhatsApp'} · ${relativeTime(proposal.sentAt)}`
                      : 'Marcar como enviada por'}
                    {!proposal.sentAt ? (
                      <>
                        <button className="secondary-button" onClick={() => void onSent(proposal.id, 'email')} type="button">Email</button>
                        <button className="secondary-button" onClick={() => void onSent(proposal.id, 'whatsapp')} type="button">WhatsApp</button>
                      </>
                    ) : null}
                  </span>
                </div>
              </>
            )}
          </article>
          <aside className="proposal-side">
            <div className="content-card">
              <span className="eyebrow">Tus propuestas</span>
              <h2>{proposals.length - sent} en borrador · {sent} enviadas</h2>
              <div className="proposal-list">
                {proposals.map((item) => (
                  <button
                    aria-current={item.id === proposal.id}
                    key={item.id}
                    onClick={() => {
                      setEditing(false);
                      onSelect(item.id);
                    }}
                    type="button"
                  >
                    <strong>{leadName(item.leadId)}</strong>
                    <span>{item.sentAt ? 'Enviada' : 'Borrador'} · {relativeTime(item.createdAt)}</span>
                  </button>
                ))}
              </div>
            </div>
            <div className="tip-card">
              <Sparkles size={19} />
              <div><strong>Consejo</strong><p>Revisa los precios y las afirmaciones antes de enviar: la propuesta sale a tu nombre.</p></div>
            </div>
          </aside>
        </section>
      )}
    </div>
  );
}
