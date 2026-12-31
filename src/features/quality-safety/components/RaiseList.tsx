'use client';

import React from 'react';
import { Pencil, Trash2, Users } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { KIND } from '../constants/qs.constants';
import type { QsKind, QsPhoto } from '../types/qs.types';
import { shortDate } from '../utils/qs.utils';
import { Thumb } from './parts';

/** One issue waiting on the raise form's list, as its row shows it. */
export interface RaiseRow { id: string; kind: QsKind; text: string; category: string; place: string; people: string; due: string; photo: QsPhoto | null; error: string }

/** The issues added so far, raised together: tap one to change it. `onSame` gives the people and due date on the form to all of them. */
export function RaiseList({ rows, onEdit, onRemove, onSame, disabled }: {
  rows: RaiseRow[]; onEdit: (id: string) => void; onRemove: (id: string) => void; onSame: (() => void) | null; disabled: boolean;
}) {
  if (!rows.length) return null;
  const icon = 'shrink-0 rounded-md p-2 text-fg-muted hover:bg-bg-subtle hover:text-fg disabled:opacity-40';
  return (
    <section aria-label="Issues added" className="rounded-xl border border-line">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
        <p className="text-xs font-bold text-fg sm:text-[13px]">{rows.length} added, not raised yet</p>
        {onSame && (
          <button type="button" onClick={onSame} disabled={disabled} title="Gives the people and due date picked below to every issue in this list"
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-2.5 text-[11px] font-semibold text-fg hover:bg-bg-subtle disabled:opacity-40">
            <Users className="h-3.5 w-3.5" />Same person and due date for all
          </button>
        )}
      </div>
      <ul className="max-h-72 divide-y divide-line overflow-y-auto">
        {rows.map((r, i) => (
          <li key={r.id} className={cx('flex items-center gap-2.5 px-3 py-2', r.error && 'bg-[var(--tt-danger)]/5')}>
            <Thumb src={r.photo?.url ?? null} type={r.photo?.type ?? null} />
            <button type="button" disabled={disabled} onClick={() => onEdit(r.id)} className="min-w-0 flex-1 text-left">
              <span className="block truncate text-[11px] text-fg-muted">{[i + 1, KIND[r.kind].one, r.category, r.place].filter(Boolean).join(' · ')}</span>
              <span className="block truncate text-sm font-semibold text-fg">{r.text}</span>
              <span className="block truncate text-[11px] text-fg-muted">{r.people} · due {shortDate(r.due)}</span>
              {r.error && <span role="alert" className="block text-[11px] font-semibold text-[var(--tt-danger)]">{r.error}</span>}
            </button>
            <button type="button" disabled={disabled} aria-label={`Change issue ${i + 1}`} onClick={() => onEdit(r.id)} className={icon}><Pencil className="h-4 w-4" /></button>
            <button type="button" disabled={disabled} aria-label={`Remove issue ${i + 1}`} onClick={() => onRemove(r.id)} className={icon}><Trash2 className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
}
