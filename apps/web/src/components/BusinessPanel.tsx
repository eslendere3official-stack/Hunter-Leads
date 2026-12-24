import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  AtSign,
  Check,
  ChevronDown,
  FileText,
  Globe,
  GlobeOff,
  LoaderCircle,
  MapPin,
  Phone,
  ScanSearch,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import type {
  Audit,
  Business,
  BusinessKind,
  ConsultantProfile,
  CreateProposalRequest,
  Lead,
  Opportunity,
  Proposal,
  ProposalChannel,
  ProposalContent,
  ProposalTone,
  ServiceId,
  UpdateLeadRequest,
} from '@hunter-leads/shared';
import { businessFit, currencyFor, diagnose, kindInfo } from '@hunter-leads/shared';
import { formatKm } from '../lib/labels';
import { leadStage, leadTone } from '../lib/lead-stage';
import { FollowUp } from './FollowUp';
import { KindIcon } from './KindIcon';
import { ProposalEditor } from './ProposalEditor';

export interface PanelActions {
  extract: (business: Business) => Promise<void>;
  updateLead: (leadId: string, input: UpdateLeadRequest) => Promise<void>;
  measure: (leadId: string) => Promise<void>;
  propose: (input: CreateProposalRequest) => Promise<void>;
  saveProposal: (proposalId: string, content: ProposalContent) => Promise<void>;
  markSent: (proposalId: string, channel: ProposalChannel) => Promise<void>;
}

interface BusinessPanelProps {
  name: string;
  kind: BusinessKind | undefined;
  /** Falta en los negocios guardados antes de que existiera el mapa. */
  business: Business | undefined;
  lead: Lead | undefined;
  /** De la más reciente a la más antigua. */
  audits: Audit[];
  proposal: Proposal | undefined;
  profile: ConsultantProfile | null;
  offerProfile: boolean;
  actions: PanelActions;
  onClose: () => void;
  onNext: () => void;
  onWide: (wide: boolean) => void;
  onAddProfile: () => void;
  onSkipProfile: () => void;
}

function Fold({ title, detail, children }: { title: string; detail: string; children: ReactNode }) {
  return (
    <section className="folded">
      <details>
        <summary className="step">
          <Check aria-hidden size={18} />
          <span>
            <b>{title}</b>
            <small>{detail}</small>
          </span>
          <ChevronDown aria-hidden size={18} />
        </summary>
        {children}
      </details>
    </section>
  );
}

function Fact({ icon, label, children }: { icon: ReactNode; label: string; children?: ReactNode }) {
  return (
    <div className={children ? '' : 'none'}>
      {icon}
      <div>
        <dt>{label}</dt>
        <dd>{children || 'No consta'}</dd>
      </div>
    </div>
  );
}

const shortUrl = (url: string) => url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

/** Los enlaces vienen de terceros: solo se abren direcciones web. */
function ExternalLink({ href }: { href: string }) {
  return /^https?:\/\//i.test(href) ? (
    <a href={href} rel="noreferrer" target="_blank">{shortUrl(href)}</a>
  ) : (
    <>{href}</>
  );
}

function ContactFacts({ lead }: { lead: Lead }) {
  return (
    <dl className="facts">
      <Fact icon={<Phone aria-hidden size={18} />} label="Teléfono">
        {lead.phone ? <a href={`tel:${lead.phone.replace(/[^\d+]/g, '')}`}>{lead.phone}</a> : null}
      </Fact>
      <Fact icon={<MapPin aria-hidden size={18} />} label="Dirección">{lead.address}</Fact>
      <Fact icon={<AtSign aria-hidden size={18} />} label="Redes y correo">
        {lead.socials.length || lead.email ? (
          <>
            {lead.socials.map((social) => (
              <div key={social}><ExternalLink href={social} /></div>
            ))}
            {lead.email ? <a href={`mailto:${lead.email}`}>{lead.email}</a> : null}
          </>
        ) : null}
      </Fact>
      <Fact icon={<Globe aria-hidden size={18} />} label="Sitio web">
        {lead.website ? <ExternalLink href={lead.website} /> : null}
      </Fact>
    </dl>
  );
}

function AddWebsite({ onSave }: { onSave: (website: string) => Promise<void> }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get('website') ?? '').trim();
    if (!text) return;
    try {
      await onSave(/^https?:\/\//i.test(text) ? text : `https://${text}`);
    } catch {
      setError('Revisa la dirección. Por ejemplo: minegocio.com');
    }
  };
  if (!open) {
    return (
      <button className="link" onClick={() => setOpen(true)} type="button">
        Sí tiene web: añadirla
      </button>
    );
  }
  return (
    <form className="inline-form" onSubmit={(event) => void submit(event)}>
      <input aria-label="Dirección de su web" autoFocus inputMode="url" name="website" placeholder="minegocio.com" />
      <button className="ghost" type="submit">Guardar</button>
      {error ? <p role="alert">{error}</p> : null}
    </form>
  );
}

function Verdict({ lead, onWebsite }: { lead: Lead; onWebsite: (website: string) => Promise<void> }) {
  if (lead.website) {
    return (
      <div className="verdict web">
        <Globe aria-hidden size={22} />
        <div>
          <b>Tiene sitio web</b>
          <span>Falta ver si le ayuda a conseguir clientes.</span>
        </div>
      </div>
    );
  }
  const query = encodeURIComponent([lead.name, lead.address].filter(Boolean).join(' '));
  return (
    <div className="verdict noweb">
      <GlobeOff aria-hidden size={22} />
      <div>
        <b>No consta que tenga web</b>
        <span>
          Compruébalo antes de escribirle:{' '}
          <a href={`https://www.google.com/search?q=${query}`} rel="noreferrer" target="_blank">
            buscar en Google
          </a>
          .
        </span>
        <AddWebsite onSave={onWebsite} />
      </div>
    </div>
  );
}

interface Quote {
  selected: ServiceId[];
  prices: Partial<Record<ServiceId, number>>;
}

function OpportunityList({
  opportunities,
  selected,
  profile,
  onToggle,
}: {
  opportunities: Opportunity[];
  selected: ServiceId[];
  profile: ConsultantProfile | null;
  onToggle: (id: ServiceId) => void;
}) {
  const mine = (item: Opportunity) => profile?.skills.includes(item.skill) === true;
  return opportunities
    .toSorted((a, b) => Number(mine(b)) - Number(mine(a)))
    .map((item) => (
      <label className="opp" key={item.id}>
        <input checked={selected.includes(item.id)} onChange={() => onToggle(item.id)} type="checkbox" />
        <span>
          <b>
            {item.title}
            {mine(item) ? <em><Sparkles aria-hidden size={14} /> Tu especialidad</em> : null}
          </b>
          <small>{item.why}</small>
        </span>
      </label>
    ));
}

export function BusinessPanel({
  name,
  kind,
  business,
  lead,
  audits,
  proposal,
  profile,
  offerProfile,
  actions,
  onClose,
  onNext,
  onWide,
  onAddProfile,
  onSkipProfile,
}: BusinessPanelProps) {
  const [busy, setBusy] = useState<'extract' | 'diagnose' | 'propose'>();
  const [error, setError] = useState('');
  const [composing, setComposing] = useState(false);
  const [quote, setQuote] = useState<Quote>();
  const [tone, setTone] = useState<ProposalTone>('close');
  const heading = useRef<HTMLHeadingElement>(null);
  const panel = useRef<HTMLElement>(null);

  const saved = leadStage(lead, proposal);
  const stage = composing ? 'proposal' : saved;
  const wide = stage === 'proposal';

  useEffect(() => onWide(wide), [wide, onWide]);
  useEffect(() => {
    panel.current?.scrollTo({ top: 0 });
    heading.current?.focus({ preventScroll: true });
  }, [stage, composing]);

  const run = async (step: NonNullable<typeof busy>, task: () => Promise<void>) => {
    setBusy(step);
    setError('');
    try {
      await task();
    } catch (failure) {
      setError(failure instanceof Error && failure.name === 'ApiError'
        ? failure.message
        : 'No pudimos completar este paso. Inténtalo de nuevo.');
    } finally {
      setBusy(undefined);
    }
  };

  const audit = audits[0];
  const measured = audits.find((item) => item.status === 'completed');
  const measuring = audit?.status === 'queued' || audit?.status === 'running';
  const measureFailed = !measured && (audit?.status === 'failed' || Boolean(error));
  const diagnosis = lead
    ? diagnose(
        { kind: lead.kind ?? 'shop', website: lead.website, phone: lead.phone, socials: lead.socials },
        measured,
      )
    : undefined;
  const available = diagnosis?.opportunities ?? [];
  const selected = (
    quote?.selected ??
    available
      .filter((item) => item.suggested || profile?.skills.includes(item.skill))
      .map((item) => item.id)
  ).filter((id) => available.some((item) => item.id === id));
  const chosen = available.filter((item) => selected.includes(item.id));
  const priceOf = (item: Opportunity) => quote?.prices[item.id] ?? item.price;
  const toggle = (id: ServiceId) =>
    setQuote({
      prices: quote?.prices ?? {},
      selected: selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id],
    });

  const currency = currencyFor(lead?.country);
  const money = (value: number) =>
    new Intl.NumberFormat('es-ES', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
      useGrouping: 'always',
    }).format(value);

  const fit = kind ? businessFit(profile, kind) : null;
  const saveWebsite = (website: string) => actions.updateLead(lead!.id, { website });
  const continueUnmeasured = () =>
    run('diagnose', () => actions.updateLead(lead!.id, { status: 'selected' }));
  const analyze = () =>
    lead!.website && !measured
      ? run('diagnose', () => actions.measure(lead!.id))
      : continueUnmeasured();

  const metrics = measured?.scores ? (
    <div className="metrics">
      {(
        [
          ['Velocidad móvil', measured.scores.performance],
          ['Uso en el móvil', measured.scores.mobile],
          ['Buscadores', measured.scores.seo],
        ] as const
      ).map(([label, score]) => (
        <div className={score < 50 ? 'bad' : score < 90 ? 'fair' : 'good'} key={label}>
          <b>{score}</b>
          <span>{label}</span>
        </div>
      ))}
    </div>
  ) : null;

  return (
    <aside
      aria-label="Negocio seleccionado"
      className={`panel ${wide ? 'wide' : ''}`}
      onKeyDown={(event) => {
        if (event.key === 'Escape') onClose();
      }}
      ref={panel}
    >
      <header>
        <span className={`ic ${lead ? leadTone(lead) : 'plain'}`}><KindIcon kind={kind} /></span>
        <div>
          <h2 ref={heading} tabIndex={-1}>{name}</h2>
          <p>
            {kind ? <span>{kindInfo[kind].singular}</span> : null}
            {business && business.distanceKm > 0 ? <span>A {formatKm(business.distanceKm)} km del centro</span> : null}
          </p>
        </div>
        <button aria-label="Cerrar" className="icon-button" onClick={onClose} type="button">
          <X size={20} />
        </button>
      </header>

      {fit ? (
        <p className="fit">
          <Sparkles aria-hidden size={18} />
          <span><b>Encaja contigo.</b> {fit.reason}</span>
        </p>
      ) : null}

      {stage === 'intro' && business ? (
        <section className="lead">
          {busy === 'extract' ? (
            <dl aria-label="Buscando sus datos" aria-live="polite" className="facts">
              {['Teléfono', 'Dirección', 'Redes y correo', 'Sitio web'].map((label) => (
                <div key={label}>
                  <LoaderCircle aria-hidden className="spin" size={18} />
                  <div><dt>{label}</dt><dd><div className="wait" /></dd></div>
                </div>
              ))}
            </dl>
          ) : (
            <>
              <p>Busca su teléfono, dirección y redes, y comprueba si tiene web.</p>
              <button className="primary" onClick={() => void run('extract', () => actions.extract(business))} type="button">
                <ScanSearch aria-hidden size={18} /> Obtener datos de contacto
              </button>
            </>
          )}
        </section>
      ) : null}

      {stage === 'contact' && lead ? (
        <section>
          <ContactFacts lead={lead} />
          <Verdict lead={lead} onWebsite={saveWebsite} />
          {measuring || busy === 'diagnose' ? (
            <>
              <button className="primary" disabled type="button">
                <LoaderCircle aria-hidden className="spin" size={18} />
                {measuring ? 'Midiendo su web…' : 'Analizando…'}
              </button>
              {measuring ? (
                <p className="muted step-note">Puede tardar un minuto. Puedes mirar otros negocios mientras tanto.</p>
              ) : null}
            </>
          ) : (
            <button className="primary" onClick={() => void analyze()} type="button">
              <Sparkles aria-hidden size={18} />
              {lead.website && measureFailed ? 'Volver a medir su web' : 'Analizar oportunidades'}
            </button>
          )}
          {lead.website && measureFailed && !measuring && !busy ? (
            <>
              {error ? null : <p className="step-error" role="alert">{audit?.error ?? 'No pudimos medir su web.'}</p>}
              <button className="ghost full" onClick={() => void continueUnmeasured()} type="button">
                Continuar sin medir
              </button>
            </>
          ) : null}
        </section>
      ) : null}

      {lead && (stage === 'diagnosis' || stage === 'proposal') ? (
        <Fold
          detail={lead.website ? 'Tiene sitio web' : 'No consta que tenga web'}
          title="Datos de contacto"
        >
          <ContactFacts lead={lead} />
          {lead.website ? null : <Verdict lead={lead} onWebsite={saveWebsite} />}
        </Fold>
      ) : null}

      {stage === 'diagnosis' && lead && diagnosis ? (
        <section className="new">
          <h3>Oportunidad <span className={`level-${diagnosis.level}`}>{diagnosis.level}</span></h3>
          <p className="level">{diagnosis.summary} Marca lo que quieras ofrecerle.</p>
          {metrics}
          {lead.website && !measured ? (
            <button
              className="ghost full"
              disabled={measuring || busy === 'diagnose'}
              onClick={() => void run('diagnose', () => actions.measure(lead.id))}
              type="button"
            >
              {measuring ? 'Midiendo su web…' : 'Medir su web'}
            </button>
          ) : null}
          <OpportunityList onToggle={toggle} opportunities={available} profile={profile} selected={selected} />
          <button className="primary" disabled={chosen.length === 0} onClick={() => setComposing(true)} type="button">
            <FileText aria-hidden size={18} /> Preparar propuesta
          </button>
        </section>
      ) : null}

      {stage === 'proposal' && lead && diagnosis && (composing || !proposal) ? (
        <>
          <Fold
            detail={`Oportunidad ${diagnosis.level}, ${chosen.length} ${chosen.length === 1 ? 'servicio elegido' : 'servicios elegidos'}`}
            title="Diagnóstico"
          >
            {metrics}
            <OpportunityList onToggle={toggle} opportunities={available} profile={profile} selected={selected} />
          </Fold>
          <section className="new">
            {offerProfile && !profile ? (
              <div className="offer">
                <UserRound aria-hidden size={20} />
                <div>
                  <b>Hazla tuya</b>
                  <p>
                    Añade tu CV o tus habilidades para presentarte en el mensaje y ver qué negocios
                    encajan contigo.
                  </p>
                  <button className="ghost" onClick={onAddProfile} type="button">Añadir mi perfil</button>
                  <button className="link" onClick={onSkipProfile} type="button">Ahora no</button>
                </div>
              </div>
            ) : null}
            <h3>¿Cuánto le vas a cobrar?</h3>
            <div className="quote">
              {chosen.map((item) => (
                <label key={item.id}>
                  <span>{item.title}</span>
                  <span className="money">
                    {currency === 'EUR' ? '€' : 'USD'}
                    <input
                      inputMode="numeric"
                      max={1_000_000}
                      min={0}
                      onChange={(event) =>
                        setQuote({
                          selected,
                          prices: {
                            ...quote?.prices,
                            [item.id]: Math.min(1_000_000, Math.max(0, event.target.valueAsNumber || 0)),
                          },
                        })
                      }
                      step={10}
                      type="number"
                      value={priceOf(item).toString()}
                    />
                  </span>
                </label>
              ))}
              <p>
                <span>Total estimado</span>
                <span>{money(chosen.reduce((sum, item) => sum + priceOf(item), 0))}</span>
              </p>
            </div>
            <div aria-label="Tono" className="seg" role="group">
              {(['close', 'formal'] as const).map((option) => (
                <button aria-pressed={tone === option} key={option} onClick={() => setTone(option)} type="button">
                  {option === 'close' ? 'Cercano' : 'Formal'}
                </button>
              ))}
            </div>
            <button
              className="primary"
              disabled={busy === 'propose' || chosen.length === 0}
              onClick={() =>
                void run('propose', async () => {
                  await actions.propose({
                    leadId: lead.id,
                    services: chosen.map((item) => ({ id: item.id, price: priceOf(item) })),
                    tone,
                  });
                  setComposing(false);
                })
              }
              type="button"
            >
              {busy === 'propose' ? (
                <><LoaderCircle aria-hidden className="spin" size={18} /> Redactando…</>
              ) : (
                <><FileText aria-hidden size={18} /> Redactar propuesta</>
              )}
            </button>
            {proposal ? (
              <button className="link centered" onClick={() => setComposing(false)} type="button">
                Volver a la propuesta anterior
              </button>
            ) : null}
          </section>
        </>
      ) : null}

      {stage === 'proposal' && !composing && proposal && lead ? (
        <ProposalEditor
          key={proposal.id}
          lead={lead}
          onNext={onNext}
          onRewrite={() => setComposing(true)}
          onSave={(content) => actions.saveProposal(proposal.id, content)}
          onSent={(channel) => actions.markSent(proposal.id, channel)}
          proposal={proposal}
        />
      ) : null}

      {error ? <p className="step-error" role="alert">{error}</p> : null}

      {lead && (stage === 'diagnosis' || stage === 'proposal') ? (
        <FollowUp lead={lead} onUpdate={(input) => actions.updateLead(lead.id, input)} />
      ) : null}
    </aside>
  );
}
