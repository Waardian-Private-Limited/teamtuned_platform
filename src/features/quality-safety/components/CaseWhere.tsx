'use client';

import React from 'react';
import { ExternalLink, MapPin } from 'lucide-react';
import { cx } from '@/theme/tokens';
import type { QsGeo, QsWhere } from '../types/qs.types';
import { mapsUrl } from './parts';

/**
 * The building drawn as a strip of its levels, top floor on top, with the issue's level filled black and named. A tall
 * tower scrolls inside the strip, with the marked level brought into view.
 */
function LevelStrip({ levels, level }: { levels: string[]; level: string | null }) {
  const box = React.useRef<HTMLOListElement>(null);
  const marked = React.useRef<HTMLLIElement>(null);
  // Scrolls the strip only (never the page) so the marked level sits in the middle.
  React.useEffect(() => {
    const b = box.current;
    const m = marked.current;
    if (b && m) b.scrollTop = Math.max(0, m.offsetTop - b.clientHeight / 2 + m.clientHeight / 2);
  }, [level, levels.length]);
  const top = [...levels].reverse();
  return (
    <ol ref={box} aria-label="Levels, top floor first" className="relative max-h-64 w-36 shrink-0 space-y-0.5 overflow-y-auto rounded-lg border border-line bg-bg-subtle/50 p-1.5 tt-scroll-hidden">
      {top.map((lv, i) => {
        const on = lv === level;
        return (
          <li key={`${i}-${lv}`} ref={on ? marked : undefined} aria-current={on ? 'location' : undefined}
            className={cx('flex h-6 items-center justify-between gap-1 rounded border px-1.5 text-[10px]',
              on ? 'border-fg bg-fg font-bold text-[var(--tt-on-primary)]' : 'border-line bg-surface text-fg-muted')}>
            <span className="truncate">{lv}</span>
            {on && <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />}
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Where the issue is, impossible to miss: the place in large type ("Tower A › Slab 5 › Pour 2"), the tower's levels with
 * this one marked, the level's pours with this one filled, the typed note, and the map of where it was raised.
 */
export function WhereCard({ where, geo, fallback }: { where: QsWhere | null | undefined; geo?: QsGeo | null; fallback: string }) {
  const w = where;
  const parts = w?.tower ? [w.tower.name, w.level, w.zone].filter(Boolean) as string[] : [];
  const title = parts.length ? parts.join(' › ') : w?.text || w?.note || fallback;
  // The note shows apart when the title is built from the layout (else it is the title).
  const note = parts.length && w?.note ? w.note : null;
  const levels = w?.tower?.levels || [];
  const zones = w?.zones || [];
  return (
    <section aria-label="Where it is" className="rounded-xl border border-line bg-surface p-3.5 sm:p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Where</p>
          <p className="mt-0.5 break-words text-lg font-bold leading-tight text-fg sm:text-xl">{title || 'Not given'}</p>
          {w?.tower && <p className="mt-0.5 text-[11px] text-fg-muted">{w.tower.kind === 'area' ? 'Area' : 'Tower'}{levels.length ? ` · ${levels.length} level${levels.length === 1 ? '' : 's'}` : ''}</p>}
        </div>
        {geo && (
          <a href={mapsUrl(geo)} target="_blank" rel="noreferrer"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-fg transition-colors hover:border-fg">
            <MapPin className="h-3.5 w-3.5" />Open in map<ExternalLink className="h-3 w-3 text-fg-muted" />
          </a>
        )}
      </div>

      {(levels.length > 0 || zones.length > 0 || note) && (
        <div className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-start">
          {levels.length > 0 && <LevelStrip levels={levels} level={w?.level ?? null} />}
          <div className="min-w-0 flex-1 space-y-3">
            {w?.level && levels.length > 0 && (
              <p className="text-sm text-fg"><span className="text-fg-muted">Level </span><span className="font-semibold">{w.level}</span></p>
            )}
            {zones.length > 0 && (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{w?.level ? `Pours of ${w.level}` : 'Pours'}</p>
                <ul className="flex flex-wrap gap-1.5">
                  {zones.map((z) => {
                    const on = z === w?.zone;
                    return (
                      <li key={z} aria-current={on ? 'location' : undefined}
                        className={cx('rounded-full border px-2.5 py-1 text-xs font-semibold', on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line text-fg-muted')}>
                        {z}
                      </li>
                    );
                  })}
                </ul>
                {!w?.zone && <p className="mt-1 text-[11px] text-fg-muted">No pour picked: anywhere on this level.</p>}
              </div>
            )}
            {note && (
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Exact spot</p>
                <p className="mt-0.5 whitespace-pre-wrap text-sm text-fg">{note}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
