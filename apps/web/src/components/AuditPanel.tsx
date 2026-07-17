import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Globe2,
  Info,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  AuditFinding,
  AuditResult,
  Lead,
  LeadInteraction,
  LeadStatus,
  UpdateLeadRequest,
} from '@hunter-leads/shared';

const severityIcon: Record<AuditFinding['severity'], typeof CircleAlert> = {
  critical: CircleAlert,
  warning: AlertTriangle,
  opportunity: Sparkles,
  passed: CheckCircle2,
};

interface AuditPanelProps {
  lead?: Lead;
  audit?: AuditResult;
  loading: boolean;
  interactions: LeadInteraction[];
  savingLead: boolean;
  onClose: () => void;
  onRunAudit: (lead: Lead) => void;
  onSaveLead: (lead: Lead, input: UpdateLeadRequest) => Promise<void>;
}

function Score({ label, value }: { label: string; value: number }) {
  const tone = value >= 75 ? 'good' : value >= 55 ? 'medium' : 'poor';

  return (
    <div className="score-card">
      <div
        aria-label={`${label}: ${value} de 100`}
        className={`score-ring score-ring--${tone}`}
        style={{
          background: `conic-gradient(var(--score-color) ${value}%, var(--score-track) ${value}%)`,
        }}
      >
        <div>
          <strong>{value}</strong>
          <small>/100</small>
        </div>
      </div>
      <span>{label}</span>
    </div>
  );
}

export function AuditPanel({
  interactions,
  lead,
  audit,
  loading,
  savingLead,
  onClose,
  onRunAudit,
  onSaveLead,
}: AuditPanelProps) {
  const [status, setStatus] = useState<LeadStatus>(lead?.status ?? 'new');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (lead) setStatus(lead.status);
    setNote('');
  }, [lead]);

  if (!lead) return null;

  const handleSave = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const input: UpdateLeadRequest = {
      status,
      ...(note.trim() ? { note: note.trim() } : {}),
    };
    try {
      await onSaveLead(lead, input);
      setNote('');
    } catch {
      // The parent surfaces the API error; preserve the note for retry.
    }
  };

  return (
    <aside className="audit-panel" aria-label={`Diagnóstico de ${lead.name}`}>
      <div className="audit-panel__header">
        <div>
          <span className="eyebrow">Diagnóstico inteligente</span>
          <h2>{lead.name}</h2>
          <p>{lead.address}</p>
        </div>
        <button
          aria-label="Cerrar diagnóstico"
          className="icon-button"
          onClick={onClose}
          type="button"
        >
          <X size={19} />
        </button>
      </div>

      {!lead.website ? (
        <div className="no-website-opportunity">
          <div className="no-website-opportunity__icon">
            <Globe2 size={25} />
          </div>
          <span className="category-badge category-badge--gold">
            Oportunidad de oro
          </span>
          <h3>Este negocio todavía no tiene sitio web</h3>
          <p>
            Su valoración de {lead.rating.toFixed(1)} con {lead.reviewCount} reseñas
            indica una reputación local sólida. Es un candidato relevante para
            explorar una propuesta de presencia digital.
          </p>
          <button className="primary-button primary-button--wide" type="button">
            <Sparkles size={16} />
            Crear propuesta inicial
          </button>
        </div>
      ) : audit ? (
        <>
          <div className="audit-panel__source">
            <span>
              <Globe2 size={14} />
              {new URL(audit.website).hostname}
            </span>
            <span className="live-dot">
              {audit.source === 'demo' ? 'Vista demo' : 'Auditoría técnica'}
            </span>
          </div>

          <div className="score-grid">
            <Score label="Velocidad" value={audit.scores.performance} />
            <Score label="Móvil" value={audit.scores.mobile} />
            <Score label="SEO" value={audit.scores.seo} />
            <Score label="Señales CTA" value={audit.scores.conversion} />
          </div>

          <section className="audit-section">
            <div className="section-heading">
              <div>
                <span className="eyebrow">Hallazgos prioritarios</span>
                <h3>Qué está frenando la captación</h3>
              </div>
              <span>{audit.findings.length} señales</span>
            </div>
            <div className="finding-list">
              {audit.findings.map((finding) => {
                const Icon = severityIcon[finding.severity];
                return (
                  <article
                    className={`finding finding--${finding.severity}`}
                    key={finding.id}
                  >
                    <div className="finding__icon">
                      <Icon size={17} />
                    </div>
                    <div>
                      <strong>{finding.title}</strong>
                      <p>{finding.description}</p>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="opportunity-card">
            <div className="opportunity-card__top">
              <div>
                <span className="eyebrow">Escenario orientativo</span>
                <h3>
                  {audit.opportunity.expected.toLocaleString('es-ES')} €
                  <small>/mes</small>
                </h3>
              </div>
              <Sparkles size={21} />
            </div>
            <div className="estimate-range">
              <span>
                Conservador
                <strong>{audit.opportunity.low.toLocaleString('es-ES')} €</strong>
              </span>
              <span>
                Esperado
                <strong>
                  {audit.opportunity.expected.toLocaleString('es-ES')} €
                </strong>
              </span>
              <span>
                Optimista
                <strong>{audit.opportunity.high.toLocaleString('es-ES')} €</strong>
              </span>
            </div>
            <p className="disclaimer">
              <Info size={13} />
              {audit.opportunity.disclaimer}
            </p>
          </section>

          <button className="primary-button primary-button--wide" type="button">
            Generar propuesta con IA
            <ArrowRight size={16} />
          </button>
        </>
      ) : (
        <div className="audit-empty">
          <div className="audit-empty__visual">
            <Globe2 size={27} />
            <span />
          </div>
          <h3>Listo para analizar</h3>
          <p>
            Ejecuta una revisión de rendimiento, experiencia móvil, SEO y señales
            de conversión.
          </p>
          <button
            className="primary-button primary-button--wide"
            disabled={loading}
            onClick={() => onRunAudit(lead)}
            type="button"
          >
            <Sparkles size={16} />
            {loading ? 'Analizando sitio…' : 'Iniciar auditoría'}
          </button>
        </div>
      )}

      <section className="lead-management">
        <div className="section-heading">
          <div><span className="eyebrow">Seguimiento</span><h3>Estado y notas</h3></div>
          <span>{interactions.length} eventos</span>
        </div>
        <form className="lead-management__form" onSubmit={handleSave}>
          <label>
            <span>Estado comercial</span>
            <select onChange={(event) => setStatus(event.target.value as LeadStatus)} value={status}>
              <option value="new">Nuevo</option>
              <option value="selected">Seleccionado</option>
              <option value="audited">Auditado</option>
              <option value="proposal_ready">Propuesta lista</option>
              <option value="contacted">Contactado</option>
              <option value="replied">Respondió</option>
              <option value="won">Ganado</option>
              <option value="dismissed">Descartado</option>
            </select>
          </label>
          <label>
            <span>Nueva nota</span>
            <textarea onChange={(event) => setNote(event.target.value)} placeholder="Próximo paso, contexto de llamada…" rows={3} value={note} />
          </label>
          <button className="secondary-button" disabled={savingLead} type="submit">
            {savingLead ? 'Guardando…' : 'Guardar seguimiento'}
          </button>
        </form>
        {interactions.length > 0 ? (
          <div className="lead-timeline">
            {interactions.slice(0, 5).map((interaction) => (
              <article key={interaction.id}>
                <strong>{interaction.type === 'note' ? 'Nota' : 'Cambio de estado'}</strong>
                {interaction.body ? <p>{interaction.body}</p> : null}
                <time>{new Date(interaction.createdAt).toLocaleString('es-ES')}</time>
              </article>
            ))}
          </div>
        ) : null}
      </section>
    </aside>
  );
}
