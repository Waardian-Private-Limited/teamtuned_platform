'use client';

import React from 'react';
import { MapPin, Play, TriangleAlert } from 'lucide-react';
import { cx } from '@/theme/tokens';
import type { QsCaseDetail } from '../types/qs.types';
import { KIND_LONG, PRIORITY_LABEL } from '../constants/qs.constants';
import { date, fieldLabel, isImage, isVideo, locationLabel } from '../utils/qs.utils';
import { MediaViewer } from './parts';

const LONG = 220;

/**
 * What is wrong, seen before anything else is read: the issue in large bold words on solid ink, its first photo beside
 * it, then its type and sub-type by name, where it is, how serious and when it is due (red when late). On top of the steps that act on it (submit the
 * work, approve, send back). `towers`: the site's tower names; `compact`: inside a dialog.
 */
export function IssueBanner({ c, towers, compact = false }: { c: QsCaseDetail; towers?: Record<string, string>; compact?: boolean }) {
  const [all, setAll] = React.useState(false);
  const [open, setOpen] = React.useState<number | null>(null);
  const photos = c.issue_photos.filter((p) => p.url && (isImage(p) || isVideo(p)));
  const first = photos[0];
  const text = c.issue_text || c.category || 'No description';
  const long = text.length > LONG;
  const named = ([['category', c.category], ['subcategory', c.subcategory], ['action', c.action_required]] as const).filter(([, v]) => v);
  // The record shows no other place card while this banner is up: the site, the place on it and the typed note.
  const place = locationLabel(c.location, towers);
  const where = [...new Set([c.site.name, place, c.where?.note].filter(Boolean))].join(' · ');
  const serious = [c.severity, c.priority === 'high' || c.priority === 'critical' ? `${PRIORITY_LABEL[c.priority]} priority` : null].filter(Boolean) as string[];
  const chip = 'inline-flex items-center gap-1 rounded-full border border-current/30 px-2.5 py-1 text-[11px] font-semibold sm:text-xs';
  return (
    <section aria-label="The issue" className="relative overflow-hidden rounded-xl bg-fg text-[var(--tt-on-primary)]">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-1.5 bg-[var(--tt-danger)]" />
      <div className={cx('flex gap-3 pl-5 pr-3.5 sm:gap-4', compact ? 'py-3' : 'py-4 sm:pr-5')}>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[11px] font-bold uppercase tracking-wider">
            <TriangleAlert className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{KIND_LONG[c.kind]}</span>
          </p>
          <p className="mt-1.5 text-sm opacity-70">Issue:</p>
          <p className={cx('whitespace-pre-wrap break-words font-bold leading-snug', compact ? 'text-base' : 'text-lg sm:text-xl')}>{long && !all ? `${text.slice(0, LONG).trimEnd()}…` : text}</p>
          {long && <button type="button" onClick={() => setAll(!all)} aria-expanded={all} className="mt-1 text-xs font-semibold underline underline-offset-2">{all ? 'Show less' : 'Read all'}</button>}
          {named.map(([k, v]) => <p key={k} className="mt-1 text-sm"><span className="opacity-70">{fieldLabel(c.form, k)}: </span><span className="font-semibold">{v}</span></p>)}
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <span className={chip}><MapPin className="h-3 w-3" aria-hidden="true" />{where}</span>
            {serious.map((s) => <span key={s} className={chip}>{s}</span>)}
            {c.due_date && (
              <span className={c.overdue ? 'inline-flex items-center rounded-full bg-[var(--tt-danger)] px-2.5 py-1 text-[11px] font-bold sm:text-xs' : chip}>
                {c.overdue ? `Overdue${c.delay_days > 0 ? ` by ${c.delay_days} day${c.delay_days === 1 ? '' : 's'}` : ''}` : `Due ${date(c.due_date)}`}
              </span>
            )}
          </div>
        </div>
        {first && (
          <button type="button" onClick={() => setOpen(0)} aria-label={`Open the photos of the issue (${photos.length})`}
            className={cx('relative shrink-0 self-start overflow-hidden rounded-lg border border-current/30', compact ? 'h-20 w-20' : 'h-24 w-24 sm:h-32 sm:w-32')}>
            {isVideo(first)
              ? <><video src={`${first.url}#t=0.1`} muted playsInline preload="metadata" aria-hidden="true" className="h-full w-full object-cover" /><span className="absolute inset-0 flex items-center justify-center"><Play className="h-5 w-5 fill-current" /></span></>
              : <img src={first.url || ''} alt="The issue" className="h-full w-full object-cover" />}
            {photos.length > 1 && <span className="absolute bottom-1 right-1 rounded bg-fg px-1.5 py-0.5 text-[10px] font-bold">+{photos.length - 1}</span>}
          </button>
        )}
      </div>
      <MediaViewer items={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </section>
  );
}
