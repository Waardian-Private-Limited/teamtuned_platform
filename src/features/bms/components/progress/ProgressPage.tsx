'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { RotateCw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { useBmsSites } from '../../hooks/useBmsSites';
import * as api from '../../api/progress.api';
import type { ProgressGrid, ProgressLevel, ProgressTower } from '../../api/progress.api';
import { pctText, qtyText } from '../../constants/commercial.constants';
import { SitePicker, useUrlState } from '../commercial/parts';
import { ProgressCurveCard, SlabCycleCard } from './ProgressInsights';

const WHOLE = '';

/** Level names of every tower in one order (bottom first), so the same level sits on the same row. */
function mergedLevels(towers: ProgressTower[]): string[] {
  const out: string[] = [];
  for (const t of towers) {
    let at = -1;
    for (const l of t.levels) {
      const name = l.level ?? WHOLE;
      const i = out.indexOf(name);
      if (i >= 0) at = i; else { out.splice(at + 1, 0, name); at += 1; }
    }
  }
  // An area without levels sits at the bottom.
  return out.includes(WHOLE) ? [WHOLE, ...out.filter((n) => n !== WHOLE)] : out;
}

/** Grey by %: none is white, almost done is dark grey, 100% is black with white text. */
function shade(pct: number): React.CSSProperties {
  const p = Math.max(0, Math.min(100, pct || 0));
  if (p >= 100) return { background: 'var(--tt-fg)', color: 'var(--tt-on-primary)' };
  const mix = Math.round(p * 0.62);
  return { background: `color-mix(in srgb, var(--tt-fg) ${mix}%, var(--tt-surface))`, color: mix > 38 ? 'var(--tt-on-primary)' : 'var(--tt-fg)' };
}

function reachedOf(l: ProgressLevel): string {
  const r = l.workflows.map((w) => w.reached).filter(Boolean) as string[];
  if (!r.length) return l.pct > 0 ? 'Started' : 'Not started';
  return r.join(' · ');
}

function ConcreteLine({ l }: { l: ProgressLevel }) {
  const c = l.concrete;
  if (!c || (c.estimate_m3 === null && !c.actual_m3)) return null;
  const over = c.estimate_m3 !== null && c.actual_m3 !== null && c.actual_m3 > c.estimate_m3;
  return (
    <span className={cx('mt-0.5 block text-[10px] tabular-nums', over ? 'rounded bg-surface px-1 font-semibold text-[var(--tt-danger)]' : 'opacity-80')}>
      Concrete {qtyText(c.actual_m3 ?? 0)} / {c.estimate_m3 === null ? '—' : qtyText(c.estimate_m3)} m³
    </span>
  );
}

function LevelCell({ l, onOpen, wide }: { l: ProgressLevel; onOpen: () => void; wide?: boolean }) {
  return (
    <button type="button" onClick={onOpen} style={shade(l.pct)} title={`${l.level ?? 'Whole area'}: ${pctText(l.pct)} · ${reachedOf(l)}`}
      className={cx('flex min-h-[3.75rem] w-full flex-col items-start justify-center rounded-lg border border-line/70 px-2.5 py-1.5 text-left transition-opacity hover:opacity-85', wide ? '' : 'min-w-[8.5rem]')}>
      <span className="text-sm font-extrabold leading-none tabular-nums">{pctText(l.pct)}</span>
      <span className="mt-1 block max-w-full truncate text-[11px] leading-tight opacity-85">{reachedOf(l)}</span>
      <ConcreteLine l={l} />
    </button>
  );
}

function Legend({ grid }: { grid: ProgressGrid }) {
  if (!grid.workflows.length) return null;
  return (
    <Card title="How % is counted" note="Each approved stage adds its weight; a pour stage counts the share of pours approved">
      <div className="space-y-3">
        {grid.workflows.map((w) => {
          const weighted = w.stages.some((s) => (s.weight ?? 0) > 0);
          return (
            <div key={w.id}>
              <p className="text-xs font-semibold text-fg">{w.name}{!weighted && <span className="font-normal text-fg-muted"> · every stage counts the same</span>}</p>
              <ol className="mt-1.5 flex flex-wrap gap-1.5">
                {w.stages.map((s, i) => (
                  <li key={s.id} className="inline-flex items-center gap-1.5 rounded-full border border-line px-2.5 py-1 text-[11px] text-fg">
                    <span className="text-fg-muted">{i + 1}.</span>{s.name}{weighted && <span className="font-semibold tabular-nums">{s.weight ?? 0}</span>}
                  </li>
                ))}
              </ol>
            </div>
          );
        })}
        <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-fg-muted">
          {[0, 25, 50, 75, 100].map((p) => <span key={p} style={shade(p)} className="inline-flex h-7 min-w-[3rem] items-center justify-center rounded-md border border-line/70 px-2 font-semibold tabular-nums">{p}%</span>)}
        </div>
      </div>
    </Card>
  );
}

/**
 * Progress of a site: the site's % big, then towers as columns and levels as rows (top floor first). Each cell is shaded
 * by its % and names the last stage fully approved; with BMS Commercial it also shows concrete poured against the
 * estimate (red when over). A cell opens the site board at that tower and level. Below: the site % over time (actual
 * only) and the slab cycle (days each level took).
 */
export function ProgressPage() {
  const router = useRouter();
  const base = useQsBase();
  const [url, setUrl] = useUrlState(['site']);
  const siteId = Number(url.site) || null;

  const meta = useBmsSites();
  const sites = meta.data?.sites || [];
  const grid = useAsync(() => api.grid(siteId!), [siteId], Boolean(siteId));
  const g = grid.data && grid.data.site.id === siteId ? grid.data : null;
  const towers = g?.towers || [];
  const rows = React.useMemo(() => mergedLevels(towers).reverse(), [towers]);
  const open = (t: ProgressTower, level: string | null) => {
    const q = new URLSearchParams({ site: String(siteId), loc: t.id });
    if (level) q.set('level', level);
    router.push(`${base}/inspections/board?${q}`);
  };
  const cellOf = (t: ProgressTower, name: string) => t.levels.find((l) => (l.level ?? WHOLE) === name) || null;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Progress" subtitle="How far the work is at each tower and level, from approved inspections"
        actions={siteId ? <Btn variant="secondary" icon={RotateCw} loading={grid.loading} onClick={() => void grid.refetch()}>Refresh</Btn> : undefined}>
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <SitePicker sites={sites} value={siteId} loading={meta.loading} onChange={(v) => setUrl({ site: v })} />
      </PageHead>

      {!siteId && !meta.loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site to see its progress.</p>}
      {!meta.loading && !sites.length && !meta.error && <p className="px-1 text-sm text-fg-muted">No sites assigned to you.</p>}
      {siteId && grid.error && <p className="text-sm text-[var(--tt-danger)]">{grid.error}</p>}
      {siteId && !g && grid.loading && <div className="h-72 animate-pulse rounded-xl bg-bg-subtle" />}

      {g && (
        <>
          <section className="flex flex-wrap items-end gap-x-8 gap-y-3 rounded-xl border border-line bg-surface p-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{g.site.name}</p>
              <p className="text-5xl font-extrabold leading-none tracking-tight text-fg tabular-nums">{pctText(g.pct)}</p>
              <p className="mt-1 text-xs text-fg-muted">done, the average of its towers</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {towers.map((t) => (
                <div key={t.id} className="min-w-[7rem] rounded-lg border border-line px-3 py-2">
                  <p className="truncate text-[11px] font-semibold text-fg-muted">{t.name}</p>
                  <p className="text-lg font-extrabold leading-tight tabular-nums text-fg">{pctText(t.pct)}</p>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-bg-subtle"><div className="h-full bg-fg" style={{ width: `${Math.min(100, t.pct)}%` }} /></div>
                </div>
              ))}
            </div>
          </section>

          {!towers.length ? (
            <div className="rounded-xl border border-line bg-surface">
              <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No towers or areas yet"
                description="Add them in BMS settings › Site setup, then switch on the workflows the site uses." />
            </div>
          ) : (
            <>
              {/* Wide screens: towers as columns, levels as rows. */}
              <section className={cx('hidden overflow-x-auto rounded-xl border border-line bg-surface p-3 md:block', grid.loading && 'opacity-70')}>
                <table className="border-separate border-spacing-1.5">
                  <thead>
                    <tr>
                      <th className="sticky left-0 z-10 bg-surface px-2 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Level</th>
                      {towers.map((t) => (
                        <th key={t.id} className="min-w-[8.5rem] px-1 text-left align-bottom">
                          <span className="block truncate text-xs font-bold text-fg">{t.name}</span>
                          <span className="block text-[11px] font-semibold tabular-nums text-fg-muted">{pctText(t.pct)}</span>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((name) => (
                      <tr key={name || 'whole'}>
                        <th scope="row" className="sticky left-0 z-10 whitespace-nowrap bg-surface px-2 text-left text-xs font-semibold text-fg">{name || 'Whole area'}</th>
                        {towers.map((t) => {
                          const l = cellOf(t, name);
                          return <td key={t.id} className="p-0">{l ? <LevelCell l={l} onOpen={() => open(t, l.level)} /> : null}</td>;
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>

              {/* Phones: one block per tower, levels top floor first. */}
              <div className={cx('flex flex-col gap-3 md:hidden', grid.loading && 'opacity-70')}>
                {towers.map((t) => (
                  <Card key={t.id} title={t.name} note={pctText(t.pct)}>
                    <ul className="space-y-1.5">
                      {[...t.levels].reverse().map((l) => (
                        <li key={l.level ?? 'whole'} className="grid grid-cols-[5.5rem_1fr] items-center gap-2">
                          <span className="truncate text-xs font-semibold text-fg">{l.level ?? 'Whole area'}</span>
                          <LevelCell wide l={l} onOpen={() => open(t, l.level)} />
                        </li>
                      ))}
                    </ul>
                  </Card>
                ))}
              </div>
            </>
          )}

          <div className="grid gap-3 xl:grid-cols-2">
            <ProgressCurveCard siteId={g.site.id} />
            <SlabCycleCard siteId={g.site.id} />
          </div>

          <Legend grid={g} />
        </>
      )}
    </div>
  );
}
