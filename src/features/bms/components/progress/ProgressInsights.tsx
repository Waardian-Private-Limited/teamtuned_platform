'use client';

import React from 'react';
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { cx } from '@/theme/tokens';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Card, Table, td } from '@/features/performance/components/ui';
import { num, shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/insights.api';
import { pctText } from '../../constants/commercial.constants';

// Two parts of the progress page for one site: the site % over time (actual only) and how long each slab level took.

function CurveTip({ active, payload }: { active?: boolean; payload?: Array<{ payload: { date: string; pct: number } }> }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-[var(--tt-shadow-md)]">
      <p className="font-bold text-fg">{shortDate(p.date)}</p>
      <p className="mt-0.5 tabular-nums text-fg">{pctText(p.pct)} done</p>
    </div>
  );
}

/** The site % at each week end, from inspection approval dates. Actual progress only: no planned dates exist yet. */
export function ProgressCurveCard({ siteId }: { siteId: number }) {
  const res = useAsync(() => api.progressCurve({ site_id: siteId }), [siteId]);
  const points = res.data && res.data.site.id === siteId ? res.data.points : null;
  return (
    <Card title="Progress over time" note="actual progress only, at each week end">
      {res.error ? <p className="text-sm text-[var(--tt-danger)]">{res.error}</p>
        : !points ? <div className="h-56 animate-pulse rounded-lg bg-bg-subtle" />
          : !points.length || points.every((p) => !p.pct) ? <p className="flex h-40 items-center justify-center text-sm text-fg-muted">No approved work in these weeks yet.</p>
            : (
              <div className={cx('h-56 w-full', res.loading && 'opacity-70')}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: -12 }}>
                    <CartesianGrid vertical={false} stroke="var(--tt-border)" />
                    <XAxis dataKey="date" tickFormatter={(d: string) => shortDate(d)} tick={{ fontSize: 11, fill: 'var(--tt-fg-muted)' }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                    <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11, fill: 'var(--tt-fg-muted)' }} axisLine={false} tickLine={false} width={44} />
                    <Tooltip content={<CurveTip />} cursor={{ stroke: 'var(--tt-border-strong)', strokeWidth: 1 }} />
                    <Line type="linear" dataKey="pct" name="Actual" stroke="var(--tt-fg)" strokeWidth={2} dot={false}
                      activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--tt-surface)', fill: 'var(--tt-fg)' }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
    </Card>
  );
}

/** Slab cycle: each level from its first inspection to its last approval at 100%. Levels with no inspection are left out. */
export function SlabCycleCard({ siteId }: { siteId: number }) {
  const res = useAsync(() => api.cycleTimes(siteId), [siteId]);
  const d = res.data && res.data.site.id === siteId ? res.data : null;
  return (
    <Card title="Slab cycle" note={d && d.avg_days_done !== null ? `finished levels took ${num(d.avg_days_done)} days on average` : 'days from the first inspection to the last approval'}>
      {res.error ? <p className="text-sm text-[var(--tt-danger)]">{res.error}</p>
        : !d ? <div className="h-40 animate-pulse rounded-lg bg-bg-subtle" />
          : !d.levels.length ? <p className="text-sm text-fg-muted">No level has an inspection yet.</p>
            : (
              <div className={cx('-mx-3 max-h-[28rem] overflow-auto border-t border-line sm:-mx-4', res.loading && 'opacity-70')}>
                <Table minWidth={560} head={[{ label: 'Place' }, { label: 'Started' }, { label: 'Finished' }, { label: 'Days', className: 'text-right' }, { label: 'State' }]}>
                  {d.levels.map((l) => (
                    <tr key={l.place}>
                      <td className={td}><span className="block max-w-[16rem] truncate font-semibold" title={l.place}>{l.place}</span></td>
                      <td className={cx(td, 'whitespace-nowrap tabular-nums')}>{shortDate(l.started)}</td>
                      <td className={cx(td, 'whitespace-nowrap tabular-nums')}>{l.finished ? shortDate(l.finished) : '—'}</td>
                      <td className={cx(td, 'text-right tabular-nums', l.done && 'font-semibold')}>{l.days}{!l.done && <span className="text-fg-muted"> so far</span>}</td>
                      <td className={td}>
                        {l.done
                          ? <span className="inline-flex items-center rounded-full border border-fg bg-fg px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tt-on-primary)]">Done</span>
                          : <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-bg-subtle px-2.5 py-0.5 text-[11px] font-semibold text-fg">In progress · {pctText(l.pct)}</span>}
                      </td>
                    </tr>
                  ))}
                </Table>
              </div>
            )}
    </Card>
  );
}
