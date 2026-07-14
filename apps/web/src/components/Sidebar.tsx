import {
  BarChart3,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  FileText,
  History,
  Search,
  Settings,
  Sparkles,
  UserRound,
  X,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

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
  badge?: string;
}

const primaryItems: NavItem[] = [
  { key: 'overview', label: 'Resumen', icon: BarChart3 },
  { key: 'prospecting', label: 'Prospección', icon: Search },
  { key: 'audits', label: 'Auditorías', icon: ClipboardCheck, badge: '3' },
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
  onNavigate: (page: PageKey) => void;
  onToggleCollapsed: () => void;
  onCloseMobile: () => void;
}

export function Sidebar({
  activePage,
  collapsed,
  mobileOpen,
  onNavigate,
  onToggleCollapsed,
  onCloseMobile,
}: SidebarProps) {
  const handleNavigate = (page: PageKey) => {
    onNavigate(page);
    onCloseMobile();
  };

  const renderItems = (items: NavItem[]) =>
    items.map(({ key, label, icon: Icon, badge }) => (
      <button
        className={`nav-item ${activePage === key ? 'nav-item--active' : ''}`}
        key={key}
        onClick={() => handleNavigate(key)}
        title={collapsed ? label : undefined}
        type="button"
      >
        <Icon aria-hidden="true" size={19} strokeWidth={1.8} />
        <span className="nav-item__label">{label}</span>
        {badge ? <span className="nav-item__badge">{badge}</span> : null}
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

        <div className="sidebar__footer">
          <div className="usage-card">
            <div className="usage-card__icon">
              <Sparkles size={15} />
            </div>
            <div className="usage-card__copy">
              <div>
                <span>Créditos beta</span>
                <strong>72%</strong>
              </div>
              <div className="usage-bar" aria-label="72 por ciento de créditos disponibles">
                <span />
              </div>
              <small>36 de 50 disponibles</small>
            </div>
          </div>
          <button className="sidebar__settings" type="button">
            <Settings size={18} />
            <span>Configuración</span>
          </button>
        </div>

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
