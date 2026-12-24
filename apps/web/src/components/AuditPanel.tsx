import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleAlert,
  Gauge,
  Globe2,
  Info,
  LoaderCircle,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import {
  defaultAuditAssumptions,
  type Audit,
  type AuditAssumptions,
  type AuditFinding,
  type Lead,
  type LeadInteraction,
  type LeadStatus,
  type UpdateLeadRequest,
} from '@hunter-leads/shared';
import { activityMeta } from './HistoryPage';

const severityIcon: Record<AuditFinding['severity'], typeof CircleAlert> = {
  critical: CircleAlert,
  warning: AlertTriangle,
  opportunity: Sparkles,
  passed: CheckCircle2,
};

interface AuditPanelProps {
  lead?: Lead;
  audit?: Audit;
  loading: boolean;
  savingEstimate: boolean;
  interactions: LeadInteraction[];
  savingLead: boolean;
  onClose: () => void;
  onRunAudit: (lead: Lead, assumptions: AuditAssumptions) => Promise<void>;
  onUpdateOpportunity: (
    audit: Audit,
    assumptions: AuditAssumptions,
  ) => Promise<void>;
  onSaveLead: (lead: Lead, input: UpdateLeadRequest) => Promise<void>;
  generatingProposal: boolean;
  onGenerateProposal: (leadId: string) => Promise<void>;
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
        <div><strong>{value}</strong><small>/100</small></div>
      </div>
      <span>{label}</span>
    </div>
  );
}

function AssumptionFields({
  assumptions,
  onChange,
}: {
  assumptions: AuditAssumptions;
  onChange: (assumptions: AuditAssumptions) => void;
}) {
  return (
    <div className="assumption-grid">
      <label>
        <span>Visitas al mes</span>
        <input
          min="1"
          onChange={(event) =>
            onChange({ ...assumptions, monthlyVisits: Number(event.target.value) })
          }
          type="number"
          value={assumptions.monthlyVisits}
        />
      </label>
      <label>
        <span>Ticket medio (€)</span>
        <input
          min="1"
          onChange={(event) =>
            onChange({ ...assumptions, averageTicket: Number(event.target.value) })
          }
          type="number"
          value={assumptions.averageTicket}
        />
      </label>
      <label>
        <span>Conversión actual (%)</span>
        <input
          max="100"
          min="0"
          onChange={(event) =>
            onChange({
              ...assumptions,
              currentConversionRate: Number(event.target.value) / 100,
            })
          }
          step="0.1"
          type="number"
          value={Number((assumptions.currentConversionRate * 100).toFixed(2))}
        />
      </label>
    </div>
  );
}

export function AuditPanel({
  interactions,
  lead,
  audit,
  loading,
  savingEstimate,
  savingLead,
  onClose,
  onRunAudit,
  onUpdateOpportunity,
  onSaveLead,
  generatingProposal,
  onGenerateProposal,
}: AuditPanelProps) {
  const [status, setStatus] = useState<LeadStatus>(lead?.status ?? 'new');
  const [note, setNote] = useState('');
  const [assumptions, setAssumptions] = useState<AuditAssumptions>({
    ...defaultAuditAssumptions,
  });

  useEffect(() => {
    if (lead) setStatus(lead.status);
    setNote('');
  }, [lead]);

  useEffect(() => {
    setAssumptions(audit?.assumptions ?? { ...defaultAuditAssumptions });
  }, [audit]);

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

  const scores = audit?.status === 'completed' ? audit.scores : null;
  const strategies = audit?.status === 'completed' ? audit.strategies : null;
  const findings = audit?.status === 'completed' ? audit.findings : null;
  const opportunity = audit?.status === 'completed' ? audit.opportunity : null;
  const hasResult = scores && findings && opportunity;

  return (
    <aside className="audit-panel" aria-label={`Diagnóstico de ${lead.name}`}>
      <div className="audit-panel__header">
        <div>
          <span className="eyebrow">Diagnóstico inteligente</span>
          <h2>{lead.name}</h2>
          <p>{lead.address}</p>
        </div>
        <button aria-label="Cerrar diagnóstico" className="icon-button" onClick={onClose} type="button">
          <X size={19} />
        </button>
      </div>

      {!lead.website ? (
        <div className="no-website-opportunity">
          <div className="no-website-opportunity__icon"><Globe2 size={25} /></div>
          <span className="category-badge category-badge--gold">Oportunidad de oro</span>
          <h3>Este negocio todavía no tiene sitio web</h3>
          <p>
            Su valoración de {lead.rating.toFixed(1)} con {lead.reviewCount} reseñas
            indica una reputación local sólida. Es un candidato relevante para
            explorar una propuesta de presencia digital.
          </p>
          <button
            className="primary-button primary-button--wide"
            disabled={generatingProposal}
            onClick={() => void onGenerateProposal(lead.id)}
            type="button"
          >
            <Sparkles size={16} />{generatingProposal ? 'Redactando…' : 'Crear propuesta inicial'}
          </button>
        </div>
      ) : audit?.status === 'queued' || audit?.status === 'running' ? (
        <div className="audit-progress" aria-live="polite">
          <LoaderCircle className="spin" size={32} />
          <span className="category-badge category-badge--active">
            {audit.status === 'queued' ? 'En cola' : 'Analizando'}
          </span>
          <h3>Auditoría en curso</h3>
          <p>
            Estamos midiendo el sitio en móvil y escritorio. Puedes cerrar este
            panel; el resultado quedará guardado en tu espacio.
          </p>
          <small>Intento registrado: {audit.attemptCount}</small>
        </div>
      ) : audit?.status === 'failed' ? (
        <div className="audit-progress audit-progress--failed">
          <CircleAlert size={32} />
          <span className="category-badge category-badge--gold">No completada</span>
          <h3>La auditoría encontró un problema</h3>
          <p>{audit.error ?? 'El proveedor no pudo completar el análisis.'}</p>
          <button
            className="primary-button primary-button--wide"
            disabled={loading}
            onClick={() => onRunAudit(lead, assumptions)}
            type="button"
          >
            <RotateCcw size={16} />{loading ? 'Programando…' : 'Reintentar auditoría'}
          </button>
        </div>
      ) : hasResult && audit ? (
        <>
          <div className="audit-panel__source">
            <span><Globe2 size={14} />{new URL(audit.website).hostname}</span>
            <span className="live-dot">
              {audit.source === 'demo' ? 'Resultado demo' : 'PageSpeed'}
            </span>
          </div>

          <div className="score-grid">
            <Score label="Velocidad" value={scores.performance} />
            <Score label="Móvil" value={scores.mobile} />
            <Score label="SEO" value={scores.seo} />
            <Score label="Señales CTA" value={scores.conversion} />
          </div>

          {strategies ? (
            <section className="strategy-comparison">
              <div><span>Móvil</span><strong>{strategies.mobile.performance}</strong></div>
              <ArrowRight size={14} />
              <div><span>Escritorio</span><strong>{strategies.desktop.performance}</strong></div>
              <small>Rendimiento Lighthouse</small>
            </section>
          ) : (
            <p className="historical-audit-note">
              Esta auditoría es anterior a la comparación móvil–escritorio.
            </p>
          )}

          <section className="audit-section">
            <div className="section-heading">
              <div><span className="eyebrow">Hallazgos prioritarios</span><h3>Qué merece revisión</h3></div>
              <span>{findings.length} señales</span>
            </div>
            <div className="finding-list">
              {findings.map((finding) => {
                const Icon = severityIcon[finding.severity];
                return (
                  <article className={`finding finding--${finding.severity}`} key={finding.id}>
                    <div className="finding__icon"><Icon size={17} /></div>
                    <div><strong>{finding.title}</strong><p>{finding.description}</p></div>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="opportunity-card">
            <div className="opportunity-card__top">
              <div>
                <span className="eyebrow">Escenario orientativo</span>
                <h3>{opportunity.expected.toLocaleString('es-ES')} €<small>/mes</small></h3>
              </div>
              <Gauge size={21} />
            </div>
            <div className="estimate-range">
              <span>Conservador<strong>{opportunity.low.toLocaleString('es-ES')} €</strong></span>
              <span>Esperado<strong>{opportunity.expected.toLocaleString('es-ES')} €</strong></span>
              <span>Optimista<strong>{opportunity.high.toLocaleString('es-ES')} €</strong></span>
            </div>
            <AssumptionFields assumptions={assumptions} onChange={setAssumptions} />
            <button
              className="secondary-button estimate-button"
              disabled={savingEstimate}
              onClick={() => onUpdateOpportunity(audit, assumptions)}
              type="button"
            >
              {savingEstimate ? 'Actualizando…' : 'Recalcular estimación'}
            </button>
            <p className="disclaimer"><Info size={13} />{opportunity.disclaimer}</p>
          </section>

          <button
            className="secondary-button primary-button--wide"
            disabled={loading}
            onClick={() => onRunAudit(lead, assumptions)}
            type="button"
          >
            <RotateCcw size={15} />Nueva medición técnica
          </button>
          <button
            className="primary-button primary-button--wide"
            disabled={generatingProposal}
            onClick={() => void onGenerateProposal(lead.id)}
            type="button"
          >
            {generatingProposal ? 'Redactando…' : 'Generar propuesta con IA'}<ArrowRight size={16} />
          </button>
        </>
      ) : (
        <div className="audit-empty">
          <div className="audit-empty__visual"><Globe2 size={27} /><span /></div>
          <h3>Listo para analizar</h3>
          <p>
            Ejecuta una revisión móvil y de escritorio. Ajusta los supuestos
            comerciales; no se tomarán como datos reales del negocio.
          </p>
          <AssumptionFields assumptions={assumptions} onChange={setAssumptions} />
          <button
            className="primary-button primary-button--wide"
            disabled={loading}
            onClick={() => onRunAudit(lead, assumptions)}
            type="button"
          >
            <Sparkles size={16} />{loading ? 'Programando…' : 'Iniciar auditoría'}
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
              <option value="new">Nuevo</option><option value="selected">Seleccionado</option>
              <option value="audited">Auditado</option><option value="proposal_ready">Propuesta lista</option>
              <option value="contacted">Contactado</option><option value="replied">Respondió</option>
              <option value="won">Ganado</option><option value="dismissed">Descartado</option>
            </select>
          </label>
          <label><span>Nueva nota</span><textarea onChange={(event) => setNote(event.target.value)} placeholder="Próximo paso, contexto de llamada…" rows={3} value={note} /></label>
          <button className="secondary-button" disabled={savingLead} type="submit">
            {savingLead ? 'Guardando…' : 'Guardar seguimiento'}
          </button>
        </form>
        {interactions.length > 0 ? (
          <div className="lead-timeline">
            {interactions.slice(0, 5).map((interaction) => (
              <article key={interaction.id}>
                <strong>{activityMeta[interaction.type].label}</strong>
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
