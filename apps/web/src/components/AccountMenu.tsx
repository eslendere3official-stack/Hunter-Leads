import { Download, LogOut, UserRound } from 'lucide-react';
import type { Lead, Viewer } from '@hunter-leads/shared';
import { downloadCsv, leadsToCsv } from '../lib/csv';
import { statusLabels } from '../lib/labels';
import { leadTone } from '../lib/lead-stage';
import { Popover } from './Popover';

interface AccountMenuProps {
  viewer: Viewer;
  leads: Lead[];
  onOpenLead: (lead: Lead) => void;
  onOpenProfile: () => void;
  onSignOut: () => Promise<void>;
}

export function AccountMenu({ viewer, leads, onOpenLead, onOpenProfile, onSignOut }: AccountMenuProps) {
  const name = viewer.profile?.displayName ?? viewer.user.name;
  return (
    <Popover
      ariaLabel={leads.length ? `Mis negocios (${leads.length}) y cuenta` : 'Mi cuenta'}
      buttonClassName="mine"
      className="mine-wrap"
      label={
        leads.length ? (
          <>
            <UserRound aria-hidden size={18} /> <em>Mis negocios</em> <i>{leads.length}</i>
          </>
        ) : (
          <>
            <UserRound aria-hidden size={18} /> <em>Mi cuenta</em>
          </>
        )
      }
    >
      {(close) => (
        <div className="menu">
          {leads.length ? (
            <div className="menu-leads">
              {leads.map((lead) => (
                <button
                  key={lead.id}
                  onClick={() => {
                    close();
                    onOpenLead(lead);
                  }}
                  type="button"
                >
                  <span className={`dot ${leadTone(lead)}`} />
                  <span>
                    <strong>{lead.name}</strong>
                    <small>{statusLabels[lead.status]}</small>
                  </span>
                </button>
              ))}
            </div>
          ) : (
            <p className="menu-empty">{name}</p>
          )}
          <div className="menu-actions">
            <button
              onClick={() => {
                close();
                onOpenProfile();
              }}
              type="button"
            >
              <UserRound aria-hidden size={18} /> {viewer.profile ? 'Mi perfil' : 'Añadir mi perfil o CV'}
            </button>
            {leads.length ? (
              <button
                onClick={() => {
                  close();
                  downloadCsv('hunter-leads.csv', leadsToCsv(leads));
                }}
                type="button"
              >
                <Download aria-hidden size={18} /> Descargar mis negocios
              </button>
            ) : null}
            <button onClick={() => void onSignOut()} type="button">
              <LogOut aria-hidden size={18} /> Cerrar sesión
            </button>
          </div>
        </div>
      )}
    </Popover>
  );
}
