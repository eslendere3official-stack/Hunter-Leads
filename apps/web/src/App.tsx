import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  Globe2,
  History,
  ListFilter,
  LogOut,
  Menu,
  Plus,
  Search,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  UserRound,
  Users,
  Zap,
} from 'lucide-react';
import type {
  Activity,
  Audit,
  AuditAssumptions,
  ConsultantProfile,
  Lead,
  LeadCategory,
  LeadInteraction,
  LeadStatus,
  Proposal,
  ProposalChannel,
  ProposalContent,
  UpdateLeadRequest,
  Usage,
  Viewer,
} from '@hunter-leads/shared';
import { AuditPanel } from './components/AuditPanel';
import { LeadTable } from './components/LeadTable';
import { Sidebar } from './components/Sidebar';
import type { PageKey } from './components/Sidebar';
import { ProposalsPage } from './components/ProposalsPage';
import { activityDetail, activityMeta, HistoryPage } from './components/HistoryPage';
import { downloadCsv, leadsToCsv } from './lib/csv';
import { relativeTime, statusLabels } from './lib/labels';
import {
  ApiError,
  createProposal,
  getLeadInteractions,
  getUsage,
  listActivity,
  listAudits,
  listLeads,
  listProposals,
  markProposalSent,
  runAudit,
  saveProfile,
  searchLeads,
  updateAuditOpportunity,
  updateLead,
  updateProposal,
} from './lib/api';

const pageMeta: Record<PageKey, { eyebrow: string; title: string }> = {
  overview: { eyebrow: 'Espacio de trabajo', title: 'Resumen' },
  prospecting: { eyebrow: 'Adquisición', title: 'Prospección local' },
  audits: { eyebrow: 'Diagnóstico', title: 'Auditorías' },
  proposals: { eyebrow: 'Ventas', title: 'Propuestas' },
  history: { eyebrow: 'Actividad', title: 'Historial' },
  profile: { eyebrow: 'Configuración', title: 'Perfil profesional' },
};

const filterOptions: Array<{
  value: 'all' | LeadCategory;
  label: string;
}> = [
  { value: 'all', label: 'Todos' },
  { value: 'active_presence', label: 'Presencia activa' },
  { value: 'golden_opportunity', label: 'Oportunidad de oro' },
  { value: 'to_contact', label: 'Por contactar' },
];

interface AppProps {
  viewer: Viewer;
  onViewerChange: (viewer: Viewer) => void;
  onSignOut: () => Promise<void>;
}

function initials(name: string) {
  return name
    .split(' ')
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase();
}

function errorMessage(error: unknown, fallback: string) {
  return error instanceof ApiError ? error.message : fallback;
}

function greeting() {
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) return 'Buenos días';
  return hour >= 12 && hour < 20 ? 'Buenas tardes' : 'Buenas noches';
}

function StatCard({
  icon: Icon,
  label,
  value,
  detail,
  tone,
}: {
  icon: typeof Users;
  label: string;
  value: string;
  detail: string;
  tone: 'blue' | 'violet' | 'gold' | 'green';
}) {
  return (
    <article className="stat-card">
      <div className={`stat-card__icon stat-card__icon--${tone}`}>
        <Icon size={19} />
      </div>
      <span>{label}</span>
      <strong>{value}</strong>
      <small>{detail}</small>
    </article>
  );
}

export function App({ viewer, onViewerChange, onSignOut }: AppProps) {
  const [activePage, setActivePage] = useState<PageKey>('overview');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [leads, setLeads] = useState<Lead[]>([]);
  const [activeFilter, setActiveFilter] = useState<'all' | LeadCategory>('all');
  const [selectedLeadId, setSelectedLeadId] = useState<string>();
  const selectedLeadRef = useRef<string | undefined>(undefined);
  const interactionRequest = useRef(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const [audits, setAudits] = useState<Audit[]>([]);
  const [interactions, setInteractions] = useState<LeadInteraction[]>([]);
  const [leadSaving, setLeadSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [estimateSaving, setEstimateSaving] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [auditLoading, setAuditLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [usage, setUsage] = useState<Usage>();
  const [activity, setActivity] = useState<Activity[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [selectedProposalId, setSelectedProposalId] = useState<string>();
  const [proposalLoading, setProposalLoading] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [textFilter, setTextFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | LeadStatus>('all');
  const [minRating, setMinRating] = useState(0);
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const hasPendingAudits = audits.some(
    (audit) => audit.status === 'queued' || audit.status === 'running',
  );

  useEffect(() => {
    void Promise.allSettled([listLeads(), listAudits(), listProposals()]).then(
      ([leadsResult, auditsResult, proposalsResult]) => {
        if (leadsResult.status === 'fulfilled') setLeads(leadsResult.value);
        else setNotice('No pudimos cargar los leads guardados.');
        if (auditsResult.status === 'fulfilled') setAudits(auditsResult.value);
        else setNotice('No pudimos cargar las auditorías guardadas.');
        if (proposalsResult.status === 'fulfilled') {
          setProposals(proposalsResult.value);
        } else setNotice('No pudimos cargar las propuestas guardadas.');
      },
    );
  }, []);

  // Con llaves: en Chrome reciente scrollTo devuelve una promesa y React la
  // trataría como función de limpieza.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activePage]);

  // El consumo y la actividad cambian con cada acción; se refrescan al navegar.
  useEffect(() => {
    void getUsage().then(setUsage).catch(() => undefined);
    if (activePage === 'overview') {
      void listActivity(30)
        .then((items) => setActivity(items.slice(0, 5)))
        .catch(() => undefined);
    }
  }, [activePage, audits, leads, proposals]);

  useEffect(() => {
    if (!hasPendingAudits) return;

    let cancelled = false;
    let timer: number | undefined;
    let failures = 0;
    const completedIds = new Set(
      audits
        .filter((audit) => audit.status === 'completed')
        .map((audit) => audit.id),
    );

    const schedule = (delay: number) => {
      timer = window.setTimeout(() => void poll(), delay);
    };
    const poll = async () => {
      if (cancelled) return;
      if (document.visibilityState === 'hidden') {
        schedule(10_000);
        return;
      }
      try {
        const latest = await listAudits();
        if (cancelled) return;
        setAudits(latest);
        const newlyCompleted = latest.filter(
          (audit) =>
            audit.status === 'completed' && !completedIds.has(audit.id),
        );
        for (const audit of newlyCompleted) completedIds.add(audit.id);
        if (newlyCompleted.length > 0) setLeads(await listLeads());
        failures = 0;
        if (
          latest.some(
            (audit) => audit.status === 'queued' || audit.status === 'running',
          )
        ) {
          schedule(3_000);
        }
      } catch {
        failures += 1;
        if (failures === 3) {
          setNotice('La actualización de auditorías está tardando más de lo esperado.');
        }
        schedule(Math.min(30_000, 3_000 * 2 ** failures));
      }
    };

    schedule(1_000);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [hasPendingAudits]);

  const refinedLeads = useMemo(() => {
    const text = textFilter.trim().toLocaleLowerCase('es');
    return leads.filter(
      (lead) =>
        (statusFilter === 'all' || lead.status === statusFilter) &&
        lead.rating >= minRating &&
        (!text ||
          `${lead.name} ${lead.address}`.toLocaleLowerCase('es').includes(text)),
    );
  }, [leads, minRating, statusFilter, textFilter]);
  const filteredLeads =
    activeFilter === 'all'
      ? refinedLeads
      : refinedLeads.filter((lead) => lead.category === activeFilter);
  const topLeads = useMemo(
    () =>
      leads
        .filter((lead) => !['won', 'dismissed'].includes(lead.status))
        .sort(
          (a, b) =>
            Number(Boolean(a.website)) - Number(Boolean(b.website)) ||
            b.reviewCount - a.reviewCount,
        )
        .slice(0, 4),
    [leads],
  );

  const selectedLead = leads.find((lead) => lead.id === selectedLeadId);
  const selectedAudit = selectedLead
    ? audits.find((audit) => audit.leadId === selectedLead.id)
    : undefined;
  const completedAudits = audits.filter((audit) => audit.status === 'completed');
  const latestAudits = audits.filter(
    (audit, index) =>
      audits.findIndex((candidate) => candidate.leadId === audit.leadId) === index,
  );
  const goldenOpportunities = leads.filter(
    (lead) => lead.category === 'golden_opportunity',
  ).length;
  const strongWithoutWebsite = leads.filter(
    (lead) => !lead.website && lead.reviewCount > 50,
  ).length;
  const contactedLeads = leads.filter((lead) =>
    ['contacted', 'replied', 'won'].includes(lead.status),
  ).length;

  const handleSearch = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSearchLoading(true);
    setSelectedLeadId(undefined);
    selectedLeadRef.current = undefined;
    interactionRequest.current += 1;
    setPanelOpen(false);

    try {
      const result = await searchLeads({ query, location });
      setLeads((current) => [
        ...result.leads,
        ...current.filter(
          (existing) => !result.leads.some((lead) => lead.id === existing.id),
        ),
      ]);
      setActiveFilter('all');
      setNotice(`${result.leads.length} leads guardados en tu espacio.`);
      try {
        setLeads(await listLeads());
      } catch {
        setNotice('Leads guardados; no pudimos refrescar la lista completa.');
      }
    } catch (error) {
      setNotice(
        errorMessage(error, 'La búsqueda no pudo completarse. Inténtalo de nuevo.'),
      );
    } finally {
      setSearchLoading(false);
    }
  };

  const handleSelectLead = (lead: Lead) => {
    setSelectedLeadId(lead.id);
    selectedLeadRef.current = lead.id;
    setPanelOpen(true);
    setInteractions([]);
    const requestId = ++interactionRequest.current;
    void getLeadInteractions(lead.id)
      .then((history) => {
        if (interactionRequest.current === requestId) setInteractions(history);
      })
      .catch(() => {
        if (interactionRequest.current === requestId) {
          setNotice('No pudimos cargar el historial del lead.');
        }
      });
  };

  const openLead = (leadId: string) => {
    const lead = leads.find((item) => item.id === leadId);
    if (!lead) return;
    setActivePage('prospecting');
    handleSelectLead(lead);
  };

  const storeProposal = (proposal: Proposal) => {
    setProposals((current) =>
      current.some((item) => item.id === proposal.id)
        ? current.map((item) => (item.id === proposal.id ? proposal : item))
        : [proposal, ...current],
    );
  };

  const refreshLeads = () =>
    listLeads()
      .then(setLeads)
      .catch(() => setNotice('No pudimos refrescar la lista de leads.'));

  const handleGenerateProposal = async (leadId: string) => {
    setProposalLoading(true);
    try {
      const proposal = await createProposal(leadId);
      storeProposal(proposal);
      setSelectedProposalId(proposal.id);
      setActivePage('proposals');
      setNotice('Propuesta guardada. Revísala antes de enviarla.');
      await refreshLeads();
    } catch (error) {
      setNotice(errorMessage(error, 'No pudimos generar la propuesta. Inténtalo de nuevo.'));
    } finally {
      setProposalLoading(false);
    }
  };

  const handleSaveProposal = async (id: string, content: ProposalContent) => {
    try {
      storeProposal(await updateProposal(id, content));
      setNotice('Propuesta actualizada.');
    } catch (error) {
      setNotice('No pudimos guardar la propuesta. Revisa los campos y los precios.');
      throw error;
    }
  };

  const handleProposalSent = async (id: string, channel: ProposalChannel) => {
    try {
      storeProposal(await markProposalSent(id, channel));
      setNotice('Propuesta marcada como enviada.');
      await refreshLeads();
    } catch (error) {
      setNotice(errorMessage(error, 'No pudimos actualizar la propuesta.'));
    }
  };

  const storeAudit = (audit: Audit) => {
    setAudits((current) =>
      [audit, ...current.filter((item) => item.id !== audit.id)].sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      ),
    );
  };

  const handleRunAudit = async (
    lead: Lead,
    assumptions: AuditAssumptions,
  ) => {
    if (!lead.website) return;
    setAuditLoading(true);
    try {
      const audit = await runAudit({ leadId: lead.id, assumptions });
      storeAudit(audit);
      setNotice(
        audit.status === 'failed'
          ? 'La auditoría anterior falló; programamos un nuevo intento.'
          : 'Auditoría programada. Puedes seguir trabajando mientras termina.',
      );
    } catch (error) {
      setNotice(
        errorMessage(error, 'No pudimos programar la auditoría. Inténtalo de nuevo.'),
      );
    } finally {
      setAuditLoading(false);
    }
  };

  const handleUpdateOpportunity = async (
    audit: Audit,
    assumptions: AuditAssumptions,
  ) => {
    setEstimateSaving(true);
    try {
      storeAudit(await updateAuditOpportunity(audit.id, assumptions));
      setNotice('Estimación actualizada con tus supuestos.');
    } catch {
      setNotice('No pudimos actualizar la estimación. Revisa los valores.');
    } finally {
      setEstimateSaving(false);
    }
  };

  const handleSaveLead = async (lead: Lead, input: UpdateLeadRequest) => {
    setLeadSaving(true);
    try {
      const saved = await updateLead(lead.id, input);
      setLeads((current) =>
        current.map((item) => (item.id === saved.id ? saved : item)),
      );
      setNotice('Lead actualizado correctamente.');
    } catch (error) {
      setNotice('No pudimos guardar los cambios del lead.');
      throw error;
    } finally {
      setLeadSaving(false);
    }

    if (selectedLeadRef.current !== lead.id) return;
    const requestId = ++interactionRequest.current;
    try {
      const history = await getLeadInteractions(lead.id);
      if (interactionRequest.current === requestId) setInteractions(history);
    } catch {
      setNotice('Cambios guardados; no pudimos refrescar el historial.');
    }
  };

  const handleSaveProfile = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setProfileSaving(true);
    const data = new FormData(event.currentTarget);
    const input: ConsultantProfile = {
      displayName: String(data.get('displayName') ?? ''),
      brandName: String(data.get('brandName') ?? ''),
      contactEmail: String(data.get('contactEmail') ?? ''),
      specialties: String(data.get('specialties') ?? '')
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      experience: String(data.get('experience') ?? ''),
      cvText: String(data.get('cvText') ?? '') || undefined,
    };
    try {
      const profile = await saveProfile(input);
      onViewerChange({ ...viewer, profile });
      setNotice('Perfil profesional actualizado.');
    } catch {
      setNotice('No pudimos guardar el perfil. Revisa los campos.');
    } finally {
      setProfileSaving(false);
    }
  };

  const renderOverview = () => (
    <div className="page-stack">
      <section className="welcome-banner">
        <div>
          <span className="eyebrow">
            {new Date().toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' })}
          </span>
          <h1>{greeting()}, {viewer.user.name.split(' ')[0]}.</h1>
          <p>
            Hay <strong>{goldenOpportunities} oportunidades prioritarias</strong>{' '}
            esperando tu próximo movimiento.
          </p>
        </div>
        <button
          className="primary-button"
          onClick={() => setActivePage('prospecting')}
          type="button"
        >
          <Search size={16} />
          Nueva búsqueda
        </button>
      </section>

      <section className="stats-grid" aria-label="Métricas principales">
        <StatCard
          detail="Guardados en tu espacio"
          icon={Users}
          label="Leads encontrados"
          tone="blue"
          value={String(leads.length)}
        />
        <StatCard
          detail={`${goldenOpportunities} de alta reputación`}
          icon={Target}
          label="Oportunidades"
          tone="gold"
          value={String(goldenOpportunities)}
        />
        <StatCard
          detail="Guardadas en tu espacio"
          icon={Zap}
          label="Auditorías listas"
          tone="violet"
          value={String(completedAudits.length)}
        />
        <StatCard
          detail="Estado persistente"
          icon={TrendingUp}
          label="Contactados"
          tone="green"
          value={String(contactedLeads)}
        />
      </section>

      <div className="overview-grid">
        <section className="content-card overview-leads">
          <div className="card-heading">
            <div>
              <span className="eyebrow">Sin web y con más reseñas primero</span>
              <h2>Leads con mayor potencial</h2>
            </div>
            <button
              className="text-button"
              onClick={() => setActivePage('prospecting')}
              type="button"
            >
              Ver todos <ArrowRight size={14} />
            </button>
          </div>
          <div className="compact-lead-list">
            {topLeads.length === 0 ? (
              <div className="empty-state">
                <Target size={26} />
                <strong>Aún no tienes leads</strong>
                <span>Haz tu primera búsqueda para empezar.</span>
              </div>
            ) : null}
            {topLeads.map((lead) => (
              <button
                className="compact-lead"
                key={lead.id}
                onClick={() => {
                  setActivePage('prospecting');
                  handleSelectLead(lead);
                }}
                type="button"
              >
                <div className="business-avatar">
                  {lead.name
                    .split(' ')
                    .slice(0, 2)
                    .map((word) => word[0])
                    .join('')}
                </div>
                <div className="compact-lead__copy">
                  <strong>{lead.name}</strong>
                  <span>{lead.address}</span>
                </div>
                <div className="compact-lead__rating">
                  <Star fill="currentColor" size={13} />
                  {lead.rating.toFixed(1)}
                </div>
                <span
                  className={`mini-status ${lead.website ? 'mini-status--web' : 'mini-status--gold'}`}
                >
                  {lead.website ? 'Con web' : 'Sin web'}
                </span>
                <ArrowRight className="compact-lead__arrow" size={16} />
              </button>
            ))}
          </div>
        </section>

        <aside className="content-card activity-card">
          <div className="card-heading">
            <div>
              <span className="eyebrow">En movimiento</span>
              <h2>Actividad reciente</h2>
            </div>
            <button className="text-button" onClick={() => setActivePage('history')} type="button">
              Ver todo
            </button>
          </div>
          <div className="timeline">
            {activity.length === 0 ? (
              <div className="empty-state"><span>Tu actividad aparecerá aquí.</span></div>
            ) : null}
            {activity.map((item) => {
              const { icon: Icon, label, tone } = activityMeta[item.type];
              return (
                <div className={`timeline__item timeline__item--${tone}`} key={item.id}>
                  <div><Icon size={15} /></div>
                  <p>
                    <strong>{label}</strong> · {activityDetail(item)}
                    <span>{relativeTime(item.createdAt)}</span>
                  </p>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      {strongWithoutWebsite > 0 ? (
        <section className="insight-banner">
          <div className="insight-banner__icon"><Sparkles size={20} /></div>
          <div>
            <span>Por dónde empezar</span>
            <strong>
              Los negocios sin web y con más de 50 reseñas tienen prioridad alta.
            </strong>
            <p>
              {strongWithoutWebsite === 1
                ? 'Tienes 1 lead que cumple esta señal.'
                : `Tienes ${strongWithoutWebsite} leads que cumplen esta señal.`}
            </p>
          </div>
          <button
            onClick={() => {
              setActiveFilter('golden_opportunity');
              setActivePage('prospecting');
            }}
            type="button"
          >
            Revisar oportunidades <ArrowRight size={15} />
          </button>
        </section>
      ) : null}
    </div>
  );

  const renderProspecting = () => (
    <div className="prospecting-layout">
      <div className="prospecting-main">
        <section className="search-hero">
          <div>
            <span className="eyebrow">Buscador local inteligente</span>
            <h1>Encuentra tu próxima oportunidad.</h1>
            <p>
              Descubre negocios locales, detecta vacíos digitales y convierte
              datos públicos en conversaciones relevantes.
            </p>
          </div>
          <form className="lead-search" onSubmit={handleSearch}>
            <label>
              <span>¿Qué tipo de negocio buscas?</span>
              <div className="input-shell">
                <Search size={17} />
                <input
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="Ej. Clínicas dentales"
                  required
                  value={query}
                />
              </div>
            </label>
            <label>
              <span>Ubicación</span>
              <div className="input-shell">
                <Globe2 size={17} />
                <input
                  onChange={(event) => setLocation(event.target.value)}
                  placeholder="Ej. Madrid"
                  required
                  value={location}
                />
              </div>
            </label>
            <button className="primary-button" disabled={searchLoading} type="submit">
              <Sparkles size={16} />
              {searchLoading ? 'Buscando…' : 'Encontrar leads'}
            </button>
          </form>
          <div className="search-hints">
            <span>Búsquedas sugeridas:</span>
            {['Restaurantes', 'Coworkings', 'Clínicas estéticas'].map((hint) => (
              <button key={hint} onClick={() => setQuery(hint)} type="button">
                {hint}
              </button>
            ))}
          </div>
        </section>

        <section className="content-card results-card">
          <div className="results-toolbar">
            <div>
              <span className="eyebrow">Tus leads</span>
              <h2>
                {leads.length} negocios guardados
                <small>
                  <span className="live-dot" />
                  {usage?.mode === 'live' ? 'Google Places' : 'Modo demostración'}
                </small>
              </h2>
            </div>
            <div className="toolbar-actions">
              <button
                className="secondary-button"
                disabled={filteredLeads.length === 0}
                onClick={() =>
                  downloadCsv(
                    `leads-${new Date().toISOString().slice(0, 10)}.csv`,
                    leadsToCsv(filteredLeads),
                  )
                }
                type="button"
              >
                <Download size={15} /> Exportar
              </button>
            </div>
          </div>

          <div className="filter-row">
            <div className="filter-tabs">
              {filterOptions.map((option) => (
                <button
                  className={activeFilter === option.value ? 'filter-tab--active' : ''}
                  key={option.value}
                  onClick={() => setActiveFilter(option.value)}
                  type="button"
                >
                  {option.label}
                  <span>
                    {option.value === 'all'
                      ? refinedLeads.length
                      : refinedLeads.filter((lead) => lead.category === option.value).length}
                  </span>
                </button>
              ))}
            </div>
            <button
              aria-expanded={filtersOpen}
              className="secondary-button compact-button"
              onClick={() => setFiltersOpen((open) => !open)}
              type="button"
            >
              <ListFilter size={15} /> Filtros
            </button>
          </div>
          {filtersOpen ? (
            <div className="filter-panel">
              <label>
                <span>Nombre o dirección</span>
                <input onChange={(event) => setTextFilter(event.target.value)} type="search" value={textFilter} />
              </label>
              <label>
                <span>Estado</span>
                <select onChange={(event) => setStatusFilter(event.target.value as 'all' | LeadStatus)} value={statusFilter}>
                  <option value="all">Todos</option>
                  {Object.entries(statusLabels).map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>
              <label>
                <span>Valoración mínima</span>
                <select onChange={(event) => setMinRating(Number(event.target.value))} value={minRating}>
                  <option value={0}>Cualquiera</option>
                  <option value={4}>4,0 o más</option>
                  <option value={4.5}>4,5 o más</option>
                </select>
              </label>
              <button
                className="text-button"
                onClick={() => {
                  setTextFilter('');
                  setStatusFilter('all');
                  setMinRating(0);
                }}
                type="button"
              >
                Limpiar
              </button>
            </div>
          ) : null}

          <LeadTable
            leads={filteredLeads}
            onSelectLead={handleSelectLead}
            selectedLeadId={selectedLeadId}
          />
        </section>
      </div>

      {panelOpen ? (
        <AuditPanel
          audit={selectedAudit}
          interactions={interactions}
          lead={selectedLead}
          loading={auditLoading}
          onClose={() => setPanelOpen(false)}
          generatingProposal={proposalLoading}
          onGenerateProposal={handleGenerateProposal}
          onRunAudit={handleRunAudit}
          onSaveLead={handleSaveLead}
          onUpdateOpportunity={handleUpdateOpportunity}
          savingEstimate={estimateSaving}
          savingLead={leadSaving}
        />
      ) : null}
    </div>
  );

  const renderAudits = () => (
    <div className="page-stack">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Inteligencia técnica</span>
          <h1>Convierte señales técnicas en oportunidades.</h1>
          <p>
            Conserva cada medición, compara móvil y escritorio y revisa los
            supuestos antes de utilizarlos en una conversación comercial.
          </p>
        </div>
        <button className="primary-button" onClick={() => setActivePage('prospecting')} type="button">
          <Plus size={16} /> Nueva auditoría
        </button>
      </section>
      <section className="audit-overview-grid">
        {latestAudits.length === 0 ? (
          <div className="content-card empty-state">
            <Zap size={26} />
            <strong>Aún no hay auditorías guardadas</strong>
            <span>Selecciona un lead con web e inicia su diagnóstico.</span>
          </div>
        ) : null}
        {latestAudits.map((audit) => {
          const lead = leads.find((item) => item.id === audit.leadId);
          if (!lead) return null;
          const scores = audit.scores;
          const average = scores
            ? Math.round(
                Object.values(scores).reduce((sum, score) => sum + score, 0) / 4,
              )
            : null;
          const statusLabel =
            audit.status === 'completed'
              ? average !== null && average < 60
                ? 'Atención alta'
                : 'Mejorable'
              : audit.status === 'failed'
                ? 'Fallida'
                : audit.status === 'running'
                  ? 'Analizando'
                  : 'En cola';
          return (
            <article className="audit-list-card" key={audit.id}>
              <div className="audit-list-card__top">
                <div className="business-avatar">
                  {lead.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}
                </div>
                <span className={audit.status === 'failed' || (average !== null && average < 60) ? 'health health--poor' : 'health health--fair'}>
                  {statusLabel}
                </span>
              </div>
              <h2>{lead.name}</h2>
              <span className="domain"><Globe2 size={13} />{new URL(audit.website).hostname}</span>
              {scores ? (
                <div className="audit-list-card__scores">
                  <span>Rendimiento <strong>{scores.performance}</strong></span>
                  <span>SEO <strong>{scores.seo}</strong></span>
                  <span>Señales CTA <strong>{scores.conversion}</strong></span>
                </div>
              ) : (
                <div className="audit-list-card__scores">
                  <span>Estado <strong>{statusLabel}</strong></span>
                  <span>Intentos <strong>{audit.attemptCount}</strong></span>
                  <span>Creada <strong>{new Date(audit.createdAt).toLocaleDateString('es-ES')}</strong></span>
                </div>
              )}
              <button
                className="secondary-button"
                onClick={() => {
                  setActivePage('prospecting');
                  handleSelectLead(lead);
                }}
                type="button"
              >
                Ver diagnóstico <ArrowRight size={14} />
              </button>
            </article>
          );
        })}
      </section>
    </div>
  );

  const renderProfile = () => (
    <div className="page-stack narrow-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Tu contexto profesional</span>
          <h1>Perfil del consultor</h1>
          <p>Esta información se guarda en tu espacio y limita el contexto de las propuestas.</p>
        </div>
        <button className="primary-button" disabled={profileSaving} form="profile-form" type="submit">
          <Check size={16} /> {profileSaving ? 'Guardando…' : 'Guardar cambios'}
        </button>
      </section>
      <section className="profile-grid">
        <aside className="content-card profile-card">
          <div className="profile-avatar">{initials(viewer.profile!.displayName)}</div>
          <h2>{viewer.profile!.displayName}</h2>
          <p>{viewer.profile!.brandName}</p>
          <span><CircleCheck size={14} /> Perfil guardado</span>
        </aside>
        <form className="content-card profile-form" id="profile-form" onSubmit={handleSaveProfile}>
          <div className="form-section-heading"><div><span className="eyebrow">Identidad</span><h2>Información profesional</h2></div></div>
          <div className="form-grid">
            <label><span>Nombre visible</span><input defaultValue={viewer.profile!.displayName} name="displayName" required /></label>
            <label><span>Marca profesional</span><input defaultValue={viewer.profile!.brandName} name="brandName" required /></label>
            <label className="form-field--wide"><span>Correo de contacto</span><input defaultValue={viewer.profile!.contactEmail} name="contactEmail" required type="email" /></label>
            <label className="form-field--wide"><span>Especialidades separadas por comas</span><input defaultValue={viewer.profile!.specialties.join(', ')} name="specialties" required /></label>
            <label className="form-field--wide"><span>Experiencia y enfoque</span><textarea defaultValue={viewer.profile!.experience} minLength={20} name="experience" required rows={5} /><small>La IA solo utilizará capacidades que declares aquí.</small></label>
            <label className="form-field--wide"><span>CV o experiencia ampliada (opcional)</span><textarea defaultValue={viewer.profile!.cvText ?? ''} name="cvText" rows={5} /><small>También se envía a la IA al generar propuestas.</small></label>
          </div>
        </form>
      </section>
    </div>
  );

  const renderPage = () => {
    switch (activePage) {
      case 'overview': return renderOverview();
      case 'prospecting': return renderProspecting();
      case 'audits': return renderAudits();
      case 'proposals': return (
        <ProposalsPage
          generating={proposalLoading}
          leads={leads}
          onGenerate={handleGenerateProposal}
          onNotice={setNotice}
          onSave={handleSaveProposal}
          onSelect={setSelectedProposalId}
          onSent={handleProposalSent}
          proposals={proposals}
          selectedId={selectedProposalId}
        />
      );
      case 'history': return <HistoryPage onOpenLead={openLead} />;
      case 'profile': return renderProfile();
    }
  };

  return (
    <div className={`app-shell ${sidebarCollapsed ? 'app-shell--collapsed' : ''}`}>
      <Sidebar
        activePage={activePage}
        collapsed={sidebarCollapsed}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        onNavigate={setActivePage}
        onToggleCollapsed={() => setSidebarCollapsed((current) => !current)}
        usage={usage}
      />
      <div className="app-content">
        <header className="topbar">
          <div className="topbar__page">
            <button
              aria-label="Abrir menú"
              className="icon-button topbar__menu"
              onClick={() => setMobileMenuOpen(true)}
              type="button"
            >
              <Menu size={20} />
            </button>
            <div>
              <span>{pageMeta[activePage].eyebrow}</span>
              <strong>{pageMeta[activePage].title}</strong>
            </div>
          </div>
          <div className="topbar__actions">
            <button aria-label="Buscar negocios" className="icon-button" onClick={() => setActivePage('prospecting')} type="button"><Search size={18} /></button>
            <button aria-label="Ver historial" className="icon-button" onClick={() => setActivePage('history')} type="button"><History size={18} /></button>
            <div className="topbar__divider" />
            <div className="user-menu-wrap">
              <button
                aria-expanded={userMenuOpen}
                aria-label="Menú de usuario"
                className="user-menu"
                onClick={() => setUserMenuOpen((open) => !open)}
                type="button"
              >
                <span className="user-menu__avatar">{initials(viewer.user.name)}</span>
                <span><strong>{viewer.user.name}</strong><small>{viewer.workspace!.name}</small></span>
                <ChevronDown size={14} />
              </button>
              {userMenuOpen ? (
                <div className="user-menu__panel">
                  <button
                    onClick={() => {
                      setUserMenuOpen(false);
                      setActivePage('profile');
                    }}
                    type="button"
                  >
                    <UserRound size={14} /> Mi perfil
                  </button>
                  <button onClick={() => void onSignOut()} type="button">
                    <LogOut size={14} /> Cerrar sesión
                  </button>
                </div>
              ) : null}
            </div>
          </div>
        </header>
        <main className="page-content">
          {notice ? (
            <button className="app-notice" onClick={() => setNotice(undefined)} type="button">
              {notice}<span>×</span>
            </button>
          ) : null}
          {renderPage()}
        </main>
      </div>
    </div>
  );
}
