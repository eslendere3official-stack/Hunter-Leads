import {
  ArrowUpRight,
  CheckCircle2,
  CircleDot,
  Globe2,
  MapPin,
  MoreHorizontal,
  Phone,
  Star,
} from 'lucide-react';
import type { Lead, LeadCategory } from '@hunter-leads/shared';

const categoryMeta: Record<
  LeadCategory,
  { label: string; className: string }
> = {
  active_presence: {
    label: 'Presencia activa',
    className: 'category-badge--active',
  },
  golden_opportunity: {
    label: 'Oportunidad de oro',
    className: 'category-badge--gold',
  },
  to_contact: {
    label: 'Por contactar',
    className: 'category-badge--contact',
  },
};

const statusLabels: Record<Lead['status'], string> = {
  new: 'Nuevo',
  selected: 'Seleccionado',
  audited: 'Auditado',
  proposal_ready: 'Propuesta lista',
  contacted: 'Contactado',
  replied: 'Respondió',
  won: 'Ganado',
  dismissed: 'Descartado',
};

interface LeadTableProps {
  leads: Lead[];
  selectedLeadId?: string;
  onSelectLead: (lead: Lead) => void;
}

export function LeadTable({
  leads,
  selectedLeadId,
  onSelectLead,
}: LeadTableProps) {
  if (leads.length === 0) {
    return (
      <div className="empty-state">
        <CircleDot size={28} />
        <strong>No hay leads en esta categoría</strong>
        <span>Prueba otro filtro o inicia una nueva búsqueda.</span>
      </div>
    );
  }

  return (
    <div className="lead-table-wrap">
      <table className="lead-table">
        <thead>
          <tr>
            <th>Negocio</th>
            <th>Reputación</th>
            <th>Presencia digital</th>
            <th>Estado</th>
            <th aria-label="Acciones" />
          </tr>
        </thead>
        <tbody>
          {leads.map((lead) => {
            const category = categoryMeta[lead.category];
            const selected = selectedLeadId === lead.id;

            return (
              <tr
                className={selected ? 'lead-table__row--selected' : undefined}
                key={lead.id}
                onClick={() => onSelectLead(lead)}
              >
                <td>
                  <div className="business-cell">
                    <div className="business-avatar">
                      {lead.name
                        .split(' ')
                        .slice(0, 2)
                        .map((word) => word[0])
                        .join('')}
                    </div>
                    <div>
                      <strong>{lead.name}</strong>
                      <span>
                        <MapPin size={13} />
                        {lead.address}
                      </span>
                    </div>
                  </div>
                </td>
                <td>
                  <div className="rating-cell">
                    <Star fill="currentColor" size={14} />
                    <strong>{lead.rating.toFixed(1)}</strong>
                    <span>({lead.reviewCount})</span>
                  </div>
                </td>
                <td>
                  <div className="presence-cell">
                    {lead.website ? (
                      <>
                        <span className="website-status website-status--online">
                          <CheckCircle2 size={14} /> Web detectada
                        </span>
                        <a
                          aria-label={`Visitar la web de ${lead.name}`}
                          href={lead.website}
                          onClick={(event) => event.stopPropagation()}
                          rel="noreferrer"
                          target="_blank"
                        >
                          <Globe2 size={13} />
                          Ver sitio
                          <ArrowUpRight size={12} />
                        </a>
                      </>
                    ) : (
                      <>
                        <span className="website-status website-status--missing">
                          <CircleDot size={14} /> Sin sitio web
                        </span>
                        {lead.phone ? (
                          <a
                            href={`tel:${lead.phone.replaceAll(' ', '')}`}
                            onClick={(event) => event.stopPropagation()}
                          >
                            <Phone size={13} />
                            {lead.phone}
                          </a>
                        ) : null}
                      </>
                    )}
                  </div>
                </td>
                <td>
                  <div className="status-cell">
                    <span className={`category-badge ${category.className}`}>
                      {category.label}
                    </span>
                    <small>{statusLabels[lead.status]}</small>
                  </div>
                </td>
                <td>
                  <button
                    aria-label={`Más acciones para ${lead.name}`}
                    className="table-action"
                    onClick={(event) => event.stopPropagation()}
                    type="button"
                  >
                    <MoreHorizontal size={18} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
