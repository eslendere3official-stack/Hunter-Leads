import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  CircleCheck,
  Download,
  Globe2,
  LayoutGrid,
  ListFilter,
  Mail,
  Menu,
  MessageCircle,
  MoreHorizontal,
  Plus,
  Search,
  Sparkles,
  Star,
  Target,
  TrendingUp,
  UserRound,
  Users,
  WandSparkles,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type {
  AuditResult,
  ConsultantProfile,
  Lead,
  LeadCategory,
  LeadInteraction,
  UpdateLeadRequest,
  Viewer,
} from '@hunter-leads/shared';
import { AuditPanel } from './components/AuditPanel';
import { LeadTable } from './components/LeadTable';
import { Sidebar } from './components/Sidebar';
import type { PageKey } from './components/Sidebar';
import { demoProposal } from './data/demo';
import {
  getLeadInteractions,
  listLeads,
  runAudit,
  saveProfile,
  searchLeads,
  updateLead,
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
  const [audits, setAudits] = useState<Record<string, AuditResult>>({});
  const [interactions, setInteractions] = useState<LeadInteraction[]>([]);
  const [leadSaving, setLeadSaving] = useState(false);
  const [profileSaving, setProfileSaving] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [auditLoading, setAuditLoading] = useState(false);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchProvider, setSearchProvider] = useState<'demo' | 'google_places'>(
    'demo',
  );
  const [query, setQuery] = useState('Clínicas dentales');
  const [location, setLocation] = useState('Madrid');

  useEffect(() => {
    void listLeads()
      .then(setLeads)
      .catch(() => setNotice('No pudimos cargar los leads guardados.'));
  }, []);

  const filteredLeads = useMemo(
    () =>
      activeFilter === 'all'
        ? leads
        : leads.filter((lead) => lead.category === activeFilter),
    [activeFilter, leads],
  );

  const selectedLead = leads.find((lead) => lead.id === selectedLeadId);
  const selectedAudit = selectedLead ? audits[selectedLead.id] : undefined;
  const goldenOpportunities = leads.filter(
    (lead) => lead.category === 'golden_opportunity',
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
      setSearchProvider(result.provider);
      setActiveFilter('all');
      setNotice(`${result.leads.length} leads guardados en tu espacio.`);
      try {
        setLeads(await listLeads());
      } catch {
        setNotice('Leads guardados; no pudimos refrescar la lista completa.');
      }
    } catch {
      setNotice('La búsqueda no pudo completarse. Inténtalo de nuevo.');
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

  const handleRunAudit = async (lead: Lead) => {
    if (!lead.website) return;
    setAuditLoading(true);
    try {
      const result = await runAudit({ leadId: lead.id, website: lead.website });
      if (result) {
        setAudits((current) => ({ ...current, [lead.id]: result }));
      }
    } finally {
      setAuditLoading(false);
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
          <span className="eyebrow">Martes, 14 de julio</span>
          <h1>Buenas tardes, {viewer.user.name.split(' ')[0]}.</h1>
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
          detail="Disponibles en esta sesión"
          icon={Zap}
          label="Auditorías listas"
          tone="violet"
          value={String(Object.keys(audits).length)}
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
              <span className="eyebrow">Últimos resultados</span>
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
            {leads.slice(0, 4).map((lead) => (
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
            <MoreHorizontal size={18} />
          </div>
          <div className="timeline">
            <div className="timeline__item timeline__item--blue">
              <div><CircleCheck size={15} /></div>
              <p>
                Auditoría completada para <strong>Clínica Aurora</strong>
                <span>Hace 18 minutos</span>
              </p>
            </div>
            <div className="timeline__item timeline__item--violet">
              <div><WandSparkles size={15} /></div>
              <p>
                Propuesta generada para <strong>Centro Velázquez</strong>
                <span>Hace 2 horas</span>
              </p>
            </div>
            <div className="timeline__item timeline__item--green">
              <div><MessageCircle size={15} /></div>
              <p>
                Marcaste <strong>Castellana Smile</strong> como contactado
                <span>Ayer, 17:42</span>
              </p>
            </div>
          </div>
        </aside>
      </div>

      <section className="insight-banner">
        <div className="insight-banner__icon"><Sparkles size={20} /></div>
        <div>
          <span>Insight de la semana</span>
          <strong>
            Los negocios sin web y con más de 50 reseñas tienen prioridad alta.
          </strong>
          <p>Has encontrado 9 perfiles que cumplen esta señal de oportunidad.</p>
        </div>
        <button onClick={() => setActivePage('prospecting')} type="button">
          Revisar oportunidades <ArrowRight size={15} />
        </button>
      </section>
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
              <span className="eyebrow">Resultados inteligentes</span>
              <h2>
                {leads.length} negocios encontrados
                <small>
                  <span className="live-dot" />
                  {searchProvider === 'demo' ? 'Modo demostración' : 'Google Places'}
                </small>
              </h2>
            </div>
            <div className="toolbar-actions">
              <button className="secondary-button" type="button">
                <Download size={15} /> Exportar
              </button>
              <button className="icon-button" type="button" aria-label="Vista de lista">
                <LayoutGrid size={17} />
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
                      ? leads.length
                      : leads.filter((lead) => lead.category === option.value).length}
                  </span>
                </button>
              ))}
            </div>
            <button className="secondary-button compact-button" type="button">
              <ListFilter size={15} /> Filtros
            </button>
          </div>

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
          onRunAudit={handleRunAudit}
          onSaveLead={handleSaveLead}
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
          <h1>Convierte fallos técnicos en oportunidades.</h1>
          <p>
            Prioriza qué negocios necesitan ayuda y transforma cada hallazgo en
            un argumento comercial comprensible.
          </p>
        </div>
        <button className="primary-button" onClick={() => setActivePage('prospecting')} type="button">
          <Plus size={16} /> Nueva auditoría
        </button>
      </section>
      <section className="audit-overview-grid">
        {Object.keys(audits).length === 0 ? (
          <div className="content-card empty-state">
            <Zap size={26} />
            <strong>Aún no hay auditorías en esta sesión</strong>
            <span>Selecciona un lead con web e inicia su diagnóstico.</span>
          </div>
        ) : null}
        {leads.filter((lead) => audits[lead.id]).map((lead) => {
          const audit = audits[lead.id]!;
          const average = Math.round(
            Object.values(audit.scores).reduce((sum, score) => sum + score, 0) /
              4,
          );
          return (
            <article className="audit-list-card" key={lead.id}>
              <div className="audit-list-card__top">
                <div className="business-avatar">
                  {lead.name.split(' ').slice(0, 2).map((word) => word[0]).join('')}
                </div>
                <span className={average < 60 ? 'health health--poor' : 'health health--fair'}>
                  {average < 60 ? 'Atención alta' : 'Mejorable'}
                </span>
              </div>
              <h2>{lead.name}</h2>
              <span className="domain"><Globe2 size={13} />{new URL(lead.website!).hostname}</span>
              <div className="audit-list-card__scores">
                <span>Rendimiento <strong>{audit?.scores.performance}</strong></span>
                <span>SEO <strong>{audit?.scores.seo}</strong></span>
                <span>Conversión <strong>{audit?.scores.conversion}</strong></span>
              </div>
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

  const renderProposals = () => (
    <div className="page-stack">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Asistente comercial</span>
          <h1>Propuestas honestas, específicas y listas para enviar.</h1>
          <p>
            La IA combina hallazgos reales con tus capacidades profesionales sin
            prometer resultados que no puedas respaldar.
          </p>
        </div>
        <button className="primary-button" type="button">
          <WandSparkles size={16} /> Generar propuesta
        </button>
      </section>
      <section className="proposal-layout">
        <article className="content-card proposal-preview">
          <div className="proposal-preview__header">
            <div>
              <span className="category-badge category-badge--active">Borrador IA</span>
              <h2>{demoProposal.subject}</h2>
              <p>Para Clínica Dental Aurora · Generada hace 2 horas</p>
            </div>
            <button className="icon-button" type="button"><MoreHorizontal size={18} /></button>
          </div>
          <div className="proposal-body">
            <span className="eyebrow">Resumen ejecutivo</span>
            <p>{demoProposal.executiveSummary}</p>
            <span className="eyebrow">Entregables recomendados</span>
            <ul>
              {demoProposal.deliverables.map((item) => (
                <li key={item}><Check size={15} />{item}</li>
              ))}
            </ul>
            <div className="price-range">
              <span>Inversión orientativa</span>
              <strong>
                {demoProposal.estimatedPrice.from.toLocaleString('es-ES')} € –{' '}
                {demoProposal.estimatedPrice.to.toLocaleString('es-ES')} €
              </strong>
            </div>
          </div>
          <div className="proposal-actions">
            <button className="secondary-button" type="button"><Mail size={15} /> Ver email</button>
            <button className="secondary-button" type="button"><MessageCircle size={15} /> Ver WhatsApp</button>
            <button className="primary-button" type="button">Revisar propuesta <ArrowRight size={15} /></button>
          </div>
        </article>
        <aside className="proposal-side">
          <div className="content-card">
            <span className="eyebrow">Estado del pipeline</span>
            <h2>4 propuestas este mes</h2>
            <div className="pipeline-bars">
              <span><i style={{ width: '100%' }} />Borradores <strong>2</strong></span>
              <span><i style={{ width: '58%' }} />Enviadas <strong>1</strong></span>
              <span><i style={{ width: '32%' }} />Respondidas <strong>1</strong></span>
            </div>
          </div>
          <div className="tip-card">
            <Sparkles size={19} />
            <div><strong>Consejo</strong><p>Las propuestas revisadas manualmente obtienen mejores respuestas que los envíos automáticos.</p></div>
          </div>
        </aside>
      </section>
    </div>
  );

  const renderHistory = () => (
    <div className="page-stack narrow-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Registro centralizado</span>
          <h1>Historial de actividad</h1>
          <p>Cada búsqueda, diagnóstico y contacto queda ordenado en un único lugar.</p>
        </div>
        <button className="secondary-button" type="button"><ChevronDown size={15} /> Últimos 30 días</button>
      </section>
      <section className="content-card history-list">
        {[
          ['Hoy, 16:42', 'Propuesta generada', 'Centro Odontológico Velázquez', WandSparkles],
          ['Hoy, 14:18', 'Auditoría completada', 'Clínica Dental Aurora', Zap],
          ['Ayer, 17:42', 'Lead marcado como contactado', 'Castellana Smile Lab', MessageCircle],
          ['Ayer, 10:06', 'Búsqueda completada', 'Clínicas dentales en Madrid', Search],
          ['12 jul, 18:15', 'Perfil profesional actualizado', 'Especialidades y experiencia', UserRound],
        ].map(([date, title, detail, Icon]) => {
          const ActivityIcon = Icon as LucideIcon;
          return (
            <article className="history-item" key={`${String(date)}-${String(title)}`}>
              <span>{String(date)}</span>
              <div className="history-item__icon"><ActivityIcon size={17} /></div>
              <div><strong>{String(title)}</strong><p>{String(detail)}</p></div>
              <button className="icon-button" type="button"><MoreHorizontal size={17} /></button>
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
            <label className="form-field--wide"><span>CV o experiencia ampliada (opcional)</span><textarea defaultValue={viewer.profile!.cvText ?? ''} name="cvText" rows={5} /></label>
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
      case 'proposals': return renderProposals();
      case 'history': return renderHistory();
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
            <button aria-label="Buscar" className="icon-button" type="button"><Search size={18} /></button>
            <button aria-label="Notificaciones" className="icon-button notification-button" type="button"><Bell size={18} /><span /></button>
            <div className="topbar__divider" />
            <button className="user-menu" onClick={() => void onSignOut()} title="Cerrar sesión" type="button">
              <span className="user-menu__avatar">{initials(viewer.user.name)}</span>
              <span><strong>{viewer.user.name}</strong><small>{viewer.workspace!.name}</small></span>
              <ChevronDown size={14} />
            </button>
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
