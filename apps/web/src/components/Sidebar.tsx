import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  History,
  Search,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Usage } from '@hunter-leads/shared';

export type PageKey =
  | 'overview'
  | 'prospecting'
  | 'audits'
  | 'proposals'
  | 'history'
  | 'profile';

interface NavItem {
  key: PageKey;
  label: string;
  icon: LucideIcon;
}

const primaryItems: NavItem[] = [
  { key: 'overview', label: 'Resumen', icon: BarChart3 },
  { key: 'prospecting', label: 'Prospección', icon: Search },
  { key: 'audits', label: 'Auditorías', icon: ClipboardCheck },
  { key: 'proposals', label: 'Propuestas', icon: FileText },
];

const secondaryItems: NavItem[] = [
  { key: 'history', label: 'Historial', icon: History },
  { key: 'profile', label: 'Mi perfil', icon: UserRound },
];

interface SidebarProps {
  activePage: PageKey;
  collapsed: boolean;
  mobileOpen: boolean;
  usage?: Usage;
  onNavigate: (page: PageKey) => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  collapsed,
  mobileOpen,
  usage,
  onNavigate,
  onToggleCollapsed,
  onCloseMobile,
}: SidebarProps) {
  const usagePercent = usage
    ? Math.min(100, Math.round((usage.usedToday / usage.dailyLimit) * 100))
    : 0;

  const handleNavigate = (page: PageKey) => {
    onNavigate(page);
    onCloseMobile();
  };

  const renderItems = (items: NavItem[]) =>
    items.map(({ key, label, icon: Icon }) => (
      <button
        className={`nav-item ${activePage === key ? 'nav-item--active' : ''}`}
        key={key}
        onClick={() => handleNavigate(key)}
        title={collapsed ? label : undefined}
        type="button"
      >
        <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
        <span className="nav-item__label">{label}</span>
      </button>
    ));

  return (
    <>
      {mobileOpen ? (
        <button
          aria-label="Cerrar navegación"
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          type="button"
        />
      ) : null}
      <aside
        className={`sidebar ${collapsed ? 'sidebar--collapsed' : ''} ${mobileOpen ? 'sidebar--mobile-open' : ''}`}
      >
        <div className="sidebar__brand">
          <div className="brand-mark" aria-hidden="true">
            <Sparkles size={18} strokeWidth={2.2} />
          </div>
          <div className="sidebar__brand-copy">
            <strong>Hunter</strong>
            <span>Leads</span>
          </div>
          <button
            aria-label="Cerrar menú"
            className="icon-button sidebar__mobile-close"
            onClick={onCloseMobile}
            type="button"
          >
            <X size={19} />
          </button>
        </div>

        <nav className="sidebar__nav" aria-label="Navegación principal">
          <span className="sidebar__eyebrow">Espacio de trabajo</span>
          {renderItems(primaryItems)}
          <span className="sidebar__eyebrow sidebar__eyebrow--spaced">
            Gestión
          </span>
          {renderItems(secondaryItems)}
        </nav>

        {usage ? (
          <div className="sidebar__footer">
            <div className="usage-card">
              <div className="usage-card__icon">
                <Sparkles size={15} />
              </div>
              <div className="usage-card__copy">
                {usage.mode === 'demo' ? (
                  <>
                    <div><span>Modo demostración</span></div>
                    <small>Los negocios son ficticios</small>
                  </>
                ) : (
                  <>
                    <div>
                      <span>Uso de hoy</span>
                      <strong>{usagePercent}%</strong>
                    </div>
                    <div className="usage-bar">
                      <span style={{ width: `${usagePercent}%` }} />
                    </div>
                    <small>{usage.usedToday} de {usage.dailyLimit} créditos</small>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : null}

        <button
          aria-label={collapsed ? 'Expandir barra lateral' : 'Contraer barra lateral'}
          className="sidebar__collapse"
          onClick={onToggleCollapsed}
          type="button"
        >
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </aside>
    </>
  );
}
