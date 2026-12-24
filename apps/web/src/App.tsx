import { useCallback, useEffect, useMemo, useState } from 'react';
import { Sparkles } from 'lucide-react';
import type {
  Audit,
  Business,
  BusinessKind,
  City,
  Lead,
  Proposal,
  SearchBusinessesResponse,
  Viewer,
} from '@hunter-leads/shared';
import { businessFit } from '@hunter-leads/shared';
import { AccountMenu } from './components/AccountMenu';
import { BusinessPanel, type PanelActions } from './components/BusinessPanel';
import { HomeSearch } from './components/HomeSearch';
import { MapBar, type Recommendation } from './components/MapBar';
import { MapScene, type PinTone } from './components/MapScene';
import { ProfileDialog } from './components/ProfileDialog';
import type { Radius } from './components/RadiusPicker';
import {
  ApiError,
  createProposal,
  listAudits,
  listLeads,
  listProposals,
  markProposalSent,
  runAudit,
  saveBusinessContact,
  saveProfile,
  searchBusinesses,
  updateLead,
  updateProposal,
} from './lib/api';
import { leadTone } from './lib/lead-stage';

const PROFILE_OFFER_KEY = 'hunter-leads:perfil-descartado';
const MAX_RECOMMENDATIONS = 8;
const noBusinesses: Business[] = [];

interface AppProps {
  viewer: Viewer;
  onViewerChange: (viewer: Viewer) => void;
  onSignOut: () => Promise<void>;
}

interface Selection {
  externalId: string;
  name: string;
  kind: BusinessKind | undefined;
  business: Business | undefined;
}

const isMeasuring = ({ status }: Audit) => status === 'queued' || status === 'running';

const replaceById = <T extends { id: string }>(items: T[], item: T) => [
  item,
  ...items.filter((current) => current.id !== item.id),
];

function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const rad = Math.PI / 180;
  const x = (b.lng - a.lng) * rad * Math.cos(((a.lat + b.lat) / 2) * rad);
  return Math.hypot(x, (b.lat - a.lat) * rad) * 6_371;
}

function leadBusiness(lead: Lead, center?: City): Business | undefined {
  if (lead.lat === undefined || lead.lng === undefined) return undefined;
  const point = { lat: lead.lat, lng: lead.lng };
  return {
    id: lead.externalId,
    name: lead.name,
    kind: lead.kind ?? 'shop',
    ...point,
    distanceKm: center ? distanceKm(center, point) : 0,
  };
}

function profileOfferDismissed() {
  try {
    return localStorage.getItem(PROFILE_OFFER_KEY) === 'true';
  } catch {
    return false;
  }
}

export function App({ viewer, onViewerChange, onSignOut }: AppProps) {
  const [screen, setScreen] = useState<'home' | 'map'>('home');
  const [city, setCity] = useState<City>();
  const [radius, setRadius] = useState<Radius>(5);
  const [kind, setKind] = useState<BusinessKind>();
  const [arrived, setArrived] = useState(false);
  const [results, setResults] = useState<SearchBusinessesResponse>();
  const [searchError, setSearchError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [selection, setSelection] = useState<Selection>();
  const [wide, setWide] = useState(false);
  const [overview, setOverview] = useState(0);
  const [profileOpen, setProfileOpen] = useState(false);
  const [offerProfile, setOfferProfile] = useState(() => !profileOfferDismissed());

  const [leads, setLeads] = useState<Lead[]>([]);
  const [audits, setAudits] = useState<Audit[]>([]);
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [loadError, setLoadError] = useState(false);

  const load = useCallback(async () => {
    setLoadError(false);
    try {
      const [savedLeads, savedAudits, savedProposals] = await Promise.all([
        listLeads(),
        listAudits(),
        listProposals(),
      ]);
      setLeads(savedLeads);
      setAudits(savedAudits);
      setProposals(savedProposals);
    } catch {
      setLoadError(true);
    }
  }, []);
  useEffect(() => void load(), [load]);

  useEffect(() => {
    if (screen !== 'map' || !city) return;
    let current = true;
    setResults(undefined);
    setSearchError('');
    searchBusinesses({
      lat: city.lat,
      lng: city.lng,
      radiusKm: radius,
      place: city.name,
      ...(kind ? { kind } : {}),
    })
      .then((response) => current && setResults(response))
      .catch(
        (error: unknown) =>
          current &&
          setSearchError(
            error instanceof ApiError ? error.message : 'No pudimos cargar los negocios.',
          ),
      );
    return () => {
      current = false;
    };
  }, [screen, city, radius, kind, attempt]);

  // Mientras haya webs midiéndose, se consulta el resultado aunque la ficha esté cerrada.
  const measuring = audits.some(isMeasuring);
  useEffect(() => {
    if (!measuring) return;
    const timer = window.setInterval(() => {
      void (async () => {
        const next = await listAudits();
        // Al terminar una medición, el negocio pasa de paso en el servidor.
        if (!next.some(isMeasuring)) setLeads(await listLeads());
        setAudits(next);
      })().catch(() => undefined);
    }, 4_000);
    return () => window.clearInterval(timer);
  }, [measuring]);

  const leadsByPlace = useMemo(
    () => new Map(leads.map((lead) => [lead.externalId, lead])),
    [leads],
  );
  const tones = useMemo(
    () => new Map<string, PinTone>(leads.map((lead) => [lead.externalId, leadTone(lead)])),
    [leads],
  );

  // Los negocios guardados de la zona siempre se ven, aunque la búsqueda muestre otros.
  const found = (arrived && results?.businesses) || noBusinesses;
  const savedNearby = !arrived || !results || !city ? noBusinesses : leads.flatMap((lead) => {
    const place = leadBusiness(lead, city);
    const listed = !place || found.some((business) => business.id === place.id);
    return listed || place.distanceKm > radius || (kind && place.kind !== kind) ? [] : [place];
  });
  const savedKey = savedNearby.map((business) => business.id).join();
  const businesses = useMemo(
    () => (savedKey ? [...found, ...savedNearby] : found),
    // Solo cambia si cambian los puntos: evita redibujar el mapa al editar un negocio.
    [found, savedKey],
  );

  const { profile } = viewer;
  const recommendations = useMemo(() => {
    if (!profile) return undefined;
    return businesses
      .flatMap((business) => {
        const status = leadsByPlace.get(business.id)?.status;
        const fit = businessFit(profile, business.kind);
        const finished = status && ['contacted', 'replied', 'won', 'dismissed'].includes(status);
        return fit && !finished ? [{ business, ...fit }] : [];
      })
      .sort((a, b) => b.score - a.score || a.business.distanceKm - b.business.distanceKm)
      .slice(0, MAX_RECOMMENDATIONS)
      .map(({ business, reason }): Recommendation => ({ business, reason }));
  }, [profile, businesses, leadsByPlace]);
  const recommended = useMemo(
    () => new Set(recommendations?.map(({ business }) => business.id)),
    [recommendations],
  );

  const select = useCallback((business: Business) => {
    setSelection({
      externalId: business.id,
      name: business.name,
      kind: business.kind,
      business,
    });
  }, []);
  const closePanel = useCallback(() => {
    setSelection(undefined);
    setWide(false);
  }, []);
  const arrive = useCallback(() => setArrived(true), []);

  const goHome = () => {
    closePanel();
    setArrived(false);
    setKind(undefined);
    // Una zona abierta desde «Mis negocios» no es una ciudad del buscador.
    if (!city?.country) setCity(undefined);
    setScreen('home');
  };
  const explore = (choice: City) => {
    closePanel();
    setArrived(false);
    setCity(choice);
    setScreen('map');
  };
  const openLead = (lead: Lead) => {
    const business = leadBusiness(lead, city);
    if (!business) {
      setSelection({ externalId: lead.externalId, name: lead.name, kind: lead.kind, business });
      return;
    }
    if (screen === 'map' && business.distanceKm <= radius && (!kind || kind === business.kind)) {
      select(business);
      return;
    }
    const { lat, lng, name } = business;
    setArrived(false);
    setKind(undefined);
    setCity({ name, region: '', country: '', lat, lng });
    setScreen('map');
    select({ ...business, distanceKm: 0 });
  };

  const actions: PanelActions = {
    extract: async (business) => {
      const lead = await saveBusinessContact(business);
      setLeads((current) => replaceById(current, lead));
    },
    updateLead: async (leadId, input) => {
      const lead = await updateLead(leadId, input);
      setLeads((current) => current.map((item) => (item.id === lead.id ? lead : item)));
    },
    measure: async (leadId) => {
      const audit = await runAudit({ leadId });
      setAudits((current) => replaceById(current, audit));
    },
    propose: async (input) => {
      const proposal = await createProposal(input);
      setProposals((current) => replaceById(current, proposal));
      setLeads(await listLeads().catch(() => leads));
    },
    saveProposal: async (proposalId, content) => {
      const proposal = await updateProposal(proposalId, content);
      setProposals((current) => current.map((item) => (item.id === proposal.id ? proposal : item)));
    },
    markSent: async (proposalId, channel) => {
      const proposal = await markProposalSent(proposalId, channel);
      setProposals((current) => current.map((item) => (item.id === proposal.id ? proposal : item)));
      setLeads(await listLeads().catch(() => leads));
    },
  };

  const skipProfile = () => {
    setOfferProfile(false);
    try {
      localStorage.setItem(PROFILE_OFFER_KEY, 'true');
    } catch {
      // Sin almacenamiento, el aviso volverá a aparecer en la próxima visita.
    }
  };

  const selectedLead = selection ? leadsByPlace.get(selection.externalId) : undefined;
  const loading = !arrived || (!results && !searchError);

  return (
    <div className={`app ${screen === 'map' ? 'on-map' : 'on-home'} ${selection ? 'has-panel' : ''}`}>
      <MapScene
        businesses={businesses}
        city={city}
        onArrive={arrive}
        onSelect={select}
        overview={overview}
        radiusKm={radius}
        recommended={recommended}
        screen={screen}
        selected={selection?.business}
        tones={tones}
        wide={wide}
      />
      <button
        aria-label="Hunter Leads, volver al inicio"
        className="brand"
        onClick={goHome}
        type="button"
      >
        <Sparkles aria-hidden size={20} /> <b>Hunter Leads</b>
      </button>
      <AccountMenu
        leads={leads}
        onOpenLead={openLead}
        onOpenProfile={() => setProfileOpen(true)}
        onSignOut={onSignOut}
        viewer={viewer}
      />

      <HomeSearch
        city={city}
        hidden={screen !== 'home' || Boolean(selection)}
        onCity={setCity}
        onExplore={explore}
        onRadius={setRadius}
        radius={radius}
      />

      {screen === 'map' && city ? (
        <MapBar
          kind={kind}
          loading={loading}
          onEditProfile={() => setProfileOpen(true)}
          onHome={goHome}
          onKind={(value) => {
            closePanel();
            setKind(value);
          }}
          onRadius={(value) => {
            if (value === radius) return;
            closePanel();
            setArrived(false);
            setRadius(value);
          }}
          onSelect={select}
          place={`${city.country ? 'en' : 'cerca de'} ${city.name}`}
          radius={radius}
          recommendations={selection ? undefined : recommendations}
          shown={businesses.length}
          total={results?.total ?? 0}
        />
      ) : null}

      {loadError || (searchError && screen === 'map') ? (
        <div className="hint hint--error" role="alert">
          {loadError ? 'No pudimos cargar tus negocios guardados.' : searchError}
          <button
            onClick={() => (loadError ? void load() : setAttempt((current) => current + 1))}
            type="button"
          >
            Reintentar
          </button>
        </div>
      ) : screen === 'map' && !loading && !selection && (leads.length === 0 || !businesses.length) ? (
        <p className="hint" role="status">
          {businesses.length ? 'Elige un negocio para empezar' : 'No encontramos negocios de este tipo aquí'}
        </p>
      ) : null}

      {results?.provider === 'demo' && screen === 'map' ? (
        <p className="demo-note">Negocios ficticios de demostración</p>
      ) : null}

      {selection ? (
        <BusinessPanel
          actions={actions}
          audits={audits.filter((audit) => audit.leadId === selectedLead?.id)}
          business={selection.business}
          key={selection.externalId}
          kind={selection.kind}
          lead={selectedLead}
          name={selection.name}
          offerProfile={offerProfile}
          onAddProfile={() => setProfileOpen(true)}
          onClose={closePanel}
          onNext={() => {
            closePanel();
            setOverview((current) => current + 1);
          }}
          onSkipProfile={skipProfile}
          onWide={setWide}
          profile={profile}
          proposal={proposals.find((proposal) => proposal.leadId === selectedLead?.id)}
        />
      ) : null}

      {profileOpen ? (
        <ProfileDialog
          fallbackName={viewer.user.name}
          onClose={() => setProfileOpen(false)}
          onSave={async (input) => {
            onViewerChange({ ...viewer, profile: await saveProfile(input) });
          }}
          profile={profile}
        />
      ) : null}
    </div>
  );
}
