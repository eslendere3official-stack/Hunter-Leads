import { ArrowLeft, ChevronDown, Pencil, Sparkles } from 'lucide-react';
import type { Business, BusinessKind } from '@hunter-leads/shared';
import { businessKinds, kindInfo } from '@hunter-leads/shared';
import { KindIcon } from './KindIcon';
import { Popover } from './Popover';
import { RadiusPicker, type Radius } from './RadiusPicker';

export interface Recommendation {
  business: Business;
  reason: string;
}

interface MapBarProps {
  place: string;
  radius: Radius;
  kind: BusinessKind | undefined;
  loading: boolean;
  total: number;
  shown: number;
  /** Sin perfil no hay recomendaciones ni se mencionan. */
  recommendations: Recommendation[] | undefined;
  onRadius: (radius: Radius) => void;
  onKind: (kind: BusinessKind | undefined) => void;
  onHome: () => void;
  onSelect: (business: Business) => void;
  onEditProfile: () => void;
}

export function MapBar({
  place,
  radius,
  kind,
  loading,
  total,
  shown,
  recommendations,
  onRadius,
  onKind,
  onHome,
  onSelect,
  onEditProfile,
}: MapBarProps) {
  const noun = kind ? kindInfo[kind].plural.toLowerCase() : total === 1 ? 'negocio' : 'negocios';
  return (
    <div className="mapbar">
      <Popover
        buttonClassName="summary"
        className="refine"
        label={
          <>
            <span role="status">
              {loading ? (
                'Buscando negocios…'
              ) : (
                <>
                  <strong>{total.toLocaleString('es-ES', { useGrouping: 'always' })} {noun}</strong>
                  <span className="summary-place"> {place}, a</span>
                  <span className="summary-dot"> ·</span> {radius} km
                </>
              )}
            </span>
            <ChevronDown aria-hidden size={18} />
          </>
        }
      >
        {(close) => (
          <>
            <h3>Radio</h3>
            <RadiusPicker
              onChange={(value) => {
                close();
                onRadius(value);
              }}
              value={radius}
            />
            <h3>Tipo de negocio</h3>
            <div className="chips">
              <button aria-pressed={!kind} className="chip" onClick={() => onKind(undefined)} type="button">
                Todos
              </button>
              {businessKinds.map((option) => (
                <button
                  aria-pressed={kind === option}
                  className="chip"
                  key={option}
                  onClick={() => onKind(option)}
                  type="button"
                >
                  {kindInfo[option].plural}
                </button>
              ))}
            </div>
            {!loading && total > shown ? (
              <p className="muted">
                Para no saturar el mapa mostramos {shown}, repartidos por la zona. Reduce el radio o
                elige un tipo para ver otros.
              </p>
            ) : null}
            <button className="ghost" onClick={onHome} type="button">
              <ArrowLeft aria-hidden size={18} /> Buscar en otra ciudad
            </button>
          </>
        )}
      </Popover>
      {recommendations && !loading && shown > 0 ? (
        <Popover
          buttonClassName="recs"
          className="recs-wrap"
          label={
            <>
              <Sparkles aria-hidden size={17} />
              {recommendations.length
                ? `${recommendations.length} ${recommendations.length === 1 ? 'encaja' : 'encajan'} contigo`
                : 'Ninguno encaja con tu perfil aquí'}
            </>
          }
        >
          {(close) => (
            <div className="menu">
              {recommendations.map(({ business, reason }) => (
                <button
                  key={business.id}
                  onClick={() => {
                    close();
                    onSelect(business);
                  }}
                  type="button"
                >
                  <span className="menu-icon"><KindIcon kind={business.kind} /></span>
                  <span>
                    <strong>{business.name}</strong>
                    <small>{reason}</small>
                  </span>
                </button>
              ))}
              <div className="menu-actions">
                <button
                  onClick={() => {
                    close();
                    onEditProfile();
                  }}
                  type="button"
                >
                  <Pencil aria-hidden size={18} /> Editar mi perfil
                </button>
              </div>
            </div>
          )}
        </Popover>
      ) : null}
    </div>
  );
}
