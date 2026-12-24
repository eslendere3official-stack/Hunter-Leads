import { useEffect, useState } from 'react';
import {
  CircleAlert,
  History,
  Mail,
  MessageCircle,
  Phone,
  Search,
  StickyNote,
  Tag,
  WandSparkles,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Activity, LeadStatus } from '@hunter-leads/shared';
import { listActivity } from '../lib/api';
import { statusLabels } from '../lib/labels';

export const activityMeta: Record<
  Activity['type'],
  { label: string; icon: LucideIcon; tone: 'blue' | 'violet' | 'green' }
> = {
  search: { label: 'Búsqueda completada', icon: Search, tone: 'blue' },
  audit_completed: { label: 'Auditoría completada', icon: Zap, tone: 'blue' },
  audit_failed: { label: 'Auditoría fallida', icon: CircleAlert, tone: 'violet' },
  proposal_created: { label: 'Propuesta generada', icon: WandSparkles, tone: 'violet' },
  note: { label: 'Nota añadida', icon: StickyNote, tone: 'green' },
  email: { label: 'Propuesta enviada por email', icon: Mail, tone: 'green' },
  whatsapp: { label: 'Propuesta enviada por WhatsApp', icon: MessageCircle, tone: 'green' },
  call: { label: 'Llamada', icon: Phone, tone: 'green' },
  status_change: { label: 'Cambio de estado', icon: Tag, tone: 'green' },
};

export function activityDetail(item: Activity) {
  const detail =
    item.type === 'status_change' && item.detail
      ? statusLabels[item.detail as LeadStatus]
      : item.detail;
  return detail ? `${item.subject} · ${detail}` : item.subject;
}

export function HistoryPage({ onOpenLead }: { onOpenLead: (leadId: string) => void }) {
  const [days, setDays] = useState(30);
  const [activity, setActivity] = useState<Activity[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void listActivity(days)
      .then((items) => {
        if (cancelled) return;
        setActivity(items);
        setFailed(false);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [days]);

  return (
    <div className="page-stack narrow-page">
      <section className="page-intro">
        <div>
          <span className="eyebrow">Registro centralizado</span>
          <h1>Historial de actividad</h1>
          <p>Tus últimas búsquedas, auditorías, propuestas y contactos.</p>
        </div>
        <select
          aria-label="Periodo"
          className="period-select"
          onChange={(event) => setDays(Number(event.target.value))}
          value={days}
        >
          <option value={7}>Últimos 7 días</option>
          <option value={30}>Últimos 30 días</option>
          <option value={90}>Últimos 90 días</option>
        </select>
      </section>
      <section className="content-card history-list">
        {failed || !activity?.length ? (
          <div className="empty-state">
            <History size={26} />
            <strong>
              {failed
                ? 'No pudimos cargar el historial'
                : activity
                  ? 'Sin actividad en este periodo'
                  : 'Cargando…'}
            </strong>
          </div>
        ) : (
          activity.map((item) => {
            const { label, icon: Icon } = activityMeta[item.type];
            return (
              <article className="history-item" key={item.id}>
                <span>
                  {new Date(item.createdAt).toLocaleString('es-ES', {
                    day: 'numeric',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })}
                </span>
                <div className="history-item__icon"><Icon size={17} /></div>
                <div><strong>{label}</strong><p>{activityDetail(item)}</p></div>
                {item.leadId ? (
                  <button className="text-button" onClick={() => onOpenLead(item.leadId!)} type="button">Ver lead</button>
                ) : null}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
