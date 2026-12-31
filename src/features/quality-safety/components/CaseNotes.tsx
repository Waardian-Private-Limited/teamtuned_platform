'use client';

import React from 'react';
import { Undo2 } from 'lucide-react';
import { formatDateTime } from '@/lib/datetime';
import { BLOCK_LABEL } from '../constants/qs.constants';
import type { QsBlockReason, QsCaseDetail, QsEvent } from '../types/qs.types';
import { shortDate } from '../utils/qs.utils';
import { PhotoGrid } from './parts';

// What people wrote on a record, easy to find: every comment and every reason given (send back, new due date, cancel,
// approval note, direct close, work taken back), newest first. The full timeline stays as it is beside it.

const str = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

/** What kind of note an event is, in words; null when it carries none worth listing. */
function noteTitle(e: QsEvent): string | null {
  const d = (e.data || {}) as Record<string, unknown>;
  if (d.part === 'time_request' && e.type === 'comment') {
    const why = BLOCK_LABEL[d.reason_type as QsBlockReason] || 'Other reason';
    return d.state === 'asked' ? `Can't do it now · ${why} · suggests ${shortDate(String(d.suggested_due))}` : d.state === 'declined' ? 'New date not given' : null;
  }
  switch (e.type) {
    case 'comment': return e.note || e.photos?.length ? 'Comment' : null;
    case 'sent_back': return 'Sent back';
    case 'due_changed': return `Due date changed${d.to ? ` to ${shortDate(String(d.to))}` : ''}`;
    case 'cancelled': return 'Cancelled';
    case 'approved': return e.note ? `Approval note${str(d.level_name) ? ` · ${str(d.level_name)}` : ''}` : null;
    case 'closed': return d.direct ? 'Closed directly' : e.note ? 'Closing remark' : null;
    case 'withdrawn': return 'Work taken back';
    default: return null;
  }
}

/** Every note of the record, newest first. */
export function notesOf(c: QsCaseDetail): { e: QsEvent; title: string }[] {
  return c.events
    .map((e) => ({ e, title: noteTitle(e) }))
    .filter((x): x is { e: QsEvent; title: string } => Boolean(x.title))
    .reverse();
}

export function CaseNotes({ c }: { c: QsCaseDetail }) {
  const list = notesOf(c);
  if (!list.length) return <p className="text-xs text-fg-muted">No notes yet. Comments and reasons (send back, new due date, cancel) show here.</p>;
  return (
    <ul className="space-y-3">
      {list.map(({ e, title }) => {
        const d = (e.data || {}) as Record<string, unknown>;
        const observation = e.type === 'closed' && d.direct ? str(d.observation) : null;
        return (
          <li key={e.id} className="border-l-2 border-line pl-3">
            <p className="text-xs text-fg"><span className="font-semibold">{title}</span><span className="text-fg-muted"> · {e.actor?.name || 'Someone'}</span></p>
            <p className="text-[11px] text-fg-muted">{formatDateTime(e.created_at)}</p>
            {e.note ? <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{e.note}</p>
              : e.type === 'withdrawn' ? <p className="mt-1 text-xs text-fg-muted">Took the work back to change it, before anyone approved it.</p> : null}
            {observation && <p className="mt-1 whitespace-pre-wrap text-xs text-fg-muted">Remark: {observation}</p>}
            {e.photos && e.photos.length > 0 && <div className="mt-1.5"><PhotoGrid photos={e.photos} size="xs" /></div>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The send back the person fixing it has to act on: the latest one, while the record is open again because of it (not
 * when the work was since sent again or taken back).
 */
export function latestSendBack(c: QsCaseDetail): QsEvent | null {
  if (c.status !== 'open') return null;
  const last = [...c.events].reverse().find((e) => e.type === 'sent_back' || e.type === 'responded' || e.type === 'withdrawn');
  return last?.type === 'sent_back' ? last : null;
}

/** A bordered card at the top of the page: what is still wrong, who said so, and when it is due now. */
export function SentBackCard({ e, count }: { e: QsEvent; count: number }) {
  const d = (e.data || {}) as Record<string, unknown>;
  return (
    <section aria-label="Sent back" className="rounded-xl border-2 border-[var(--tt-danger)] bg-surface p-3.5 sm:p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Undo2 className="h-4 w-4 text-[var(--tt-danger)]" aria-hidden="true" />
        <h2 className="text-sm font-bold text-fg">Sent back{count > 1 ? ` ×${count}` : ''}: fix this and submit again</h2>
      </div>
      <p className="mt-2 whitespace-pre-wrap text-base font-semibold text-fg">{e.note || 'No reason given.'}</p>
      <p className="mt-1.5 text-[11px] text-fg-muted">
        {e.actor?.name || 'Someone'} · {formatDateTime(e.created_at)}
        {str(d.due_to) ? <> · new due date <span className="font-semibold text-fg">{shortDate(String(d.due_to))}</span></> : null}
      </p>
      {e.photos && e.photos.length > 0 && <div className="mt-2"><PhotoGrid photos={e.photos} size="sm" /></div>}
    </section>
  );
}
