'use client';

import React from 'react';
import { Ban, Check, CheckCheck, ClipboardCheck, Clock, FileSignature, Flag, MessageSquare, Undo2, UserRoundCog, XCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { GeoChip, PhotoGrid } from '@/features/quality-safety/components/parts';
import type { EventType, InspectionEvent, InspectionResult } from '../../api/inspections.api';
import { EVENT_LABEL, RESULT_LABEL } from '../../constants/inspections.constants';

const ICON: Record<EventType, React.ComponentType<{ className?: string }>> = {
  raised: Flag, submitted: ClipboardCheck, approved: Check, sent_back: Undo2, rejected: XCircle, withdrawn: Undo2, signoff_waiting: Clock,
  completed: CheckCheck, signed_off: FileSignature, reassigned: UserRoundCog, cancelled: Ban, comment: MessageSquare,
};
const TONE: Partial<Record<EventType, 'ink' | 'danger'>> = { approved: 'ink', completed: 'ink', signed_off: 'ink', submitted: 'ink', sent_back: 'danger', rejected: 'danger', cancelled: 'danger' };

const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

/** What an event's data says, in words. */
function detail(e: InspectionEvent): string | null {
  const d = e.data || {};
  switch (e.type) {
    case 'submitted': {
      const parts = [d.round ? `Round ${d.round}` : null, d.result ? RESULT_LABEL[d.result as InspectionResult] : null,
        Number(d.not_ok) > 0 ? `${d.not_ok} Not OK` : null, d.picked_up ? 'picked up from the site' : null];
      const cases = Array.isArray(d.cases) && d.cases.length ? `Raised ${d.cases.join(', ')}` : null;
      return [parts.filter(Boolean).join(' · '), cases].filter(Boolean).join('. ') || null;
    }
    case 'approved': return str(d.level_name);
    case 'rejected': return d.by_checklist ? 'A check that stops the work was Not OK' : null;
    case 'signed_off': return [str(d.person) && `${d.person}${str(d.party) ? ` for ${d.party}` : ''}`, str(d.signed_at) && `signed ${formatDateTime(String(d.signed_at))}`].filter(Boolean).join(' · ') || null;
    case 'reassigned': return `${str(d.from_name) || 'Anyone at the site'} → ${str(d.to_name) || 'Anyone at the site'}`;
    case 'raised': return d.reinspection_of ? 'Raised again after a rejection' : null;
    default: return null;
  }
}

/** Every step of an inspection, oldest first. */
export function InspectionTimeline({ events }: { events: InspectionEvent[] }) {
  if (!events.length) return <p className="text-xs text-fg-muted">Nothing yet.</p>;
  return (
    <ol className="relative space-y-4 before:absolute before:bottom-2 before:left-[13px] before:top-2 before:w-px before:bg-line">
      {events.map((e) => {
        const Icon = ICON[e.type] || Flag;
        const tone = TONE[e.type];
        const text = detail(e);
        return (
          <li key={e.id} className="relative flex gap-3">
            <span className={cx('relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border bg-surface',
              tone === 'ink' && 'border-fg bg-fg text-[var(--tt-on-primary)]', tone === 'danger' && 'border-[var(--tt-danger)] text-[var(--tt-danger)]', !tone && 'border-line text-fg-muted')}>
              <Icon className="h-3.5 w-3.5" />
            </span>
            <div className="min-w-0 flex-1 space-y-1 pt-0.5">
              <p className="text-xs text-fg"><span className="font-semibold">{EVENT_LABEL[e.type] || e.type}</span>{e.actor && <span className="text-fg-muted"> · {e.actor.name}</span>}</p>
              <p className="flex flex-wrap items-center gap-2 text-[11px] text-fg-muted">{formatDateTime(e.at)}<GeoChip geo={e.geo} /></p>
              {text && <p className="text-xs text-fg">{text}</p>}
              {e.note && <p className="whitespace-pre-wrap text-xs text-fg">{e.note}</p>}
              {e.photos && e.photos.length > 0 && <PhotoGrid photos={e.photos} size="xs" />}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
