'use client';

import React from 'react';
import { useSearchParams } from 'next/navigation';
import { Building2, Crown, Trophy } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { FaceAvatar } from '@/features/labour/components/shared/FaceAvatar';
import { PageHead } from '@/features/performance/components/ui';
import { leaderboard } from '../api/leaderboard.api';
import { PARTS } from '../constants/qs.constants';
import type { LbCompleter, LbMe, LbPeriod, LbRaiser, LbReason, LbSite } from '../types/leaderboard.types';
import type { QsPart } from '../types/qs.types';

type Board = 'raisers' | 'completers' | 'sites';
/** One line of any board, ready to draw. */
interface Row { id: number; rank: number; name: string; photo: string | null; score: number; note: string; mine: boolean; site?: LbSite }

const PERIODS: { value: LbPeriod; label: string }[] = [{ value: 'day', label: 'Today' }, { value: 'week', label: '7 days' }, { value: 'month', label: '30 days' }];
const BOARDS: { value: Board; label: string }[] = [{ value: 'raisers', label: 'Top raisers' }, { value: 'completers', label: 'Top completers' }, { value: 'sites', label: 'Best sites' }];
const HOW: Record<Board, string> = {
  raisers: '1 point for each issue raised. Up to 10 a day count.',
  completers: 'Points when the work is approved: early 12, on time 10, up to 3 days late 5, later 2. Each send back −3, each open overdue −2.',
  sites: 'Out of 100: closed on time 40, reporting 30, right first time 20, no repeats 10. A site that hardly reports is not ranked.',
};
const REASON: Record<LbReason, string> = { low_reporting: 'Not enough reporting', no_work: 'No finished work yet', serious_incident: 'Serious incident in the last 30 days' };
const PART_MAX = [['on_time', 'Closed on time', 40], ['reporting', 'Reporting', 30], ['first_time', 'Right first time', 20], ['no_repeat', 'No repeats', 10]] as const;

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const ordinal = (n: number) => `${n}${n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
const doneNote = (r: LbCompleter) => [`${r.done} done`, r.early && `${r.early} early`, r.on_time && `${r.on_time} on time`, r.late && `${r.late} late`].filter(Boolean).join(' · ');

/** First in the middle on the tallest block. */
function Podium({ rows, unit }: { rows: Row[]; unit: string }) {
  const seats = [rows[1], rows[0], rows[2]];
  return (
    <ol aria-label="Top three" className="mx-auto flex w-full max-w-xl items-end justify-center gap-2 px-3 pt-6 sm:gap-4">
      {seats.map((r, i) => {
        const first = i === 1;
        if (!r) return <li key={i} aria-hidden className="w-1/3" />;
        return (
          <li key={r.id} className="flex w-1/3 min-w-0 flex-col items-center">
            <Crown aria-hidden className={cx('mb-1 h-6 w-6', first ? 'fill-[var(--tt-warning)] text-[var(--tt-warning)]' : 'invisible')} />
            {r.site
              ? <span className={cx('flex items-center justify-center rounded-full border border-line bg-bg-subtle', first ? 'h-16 w-16' : 'h-12 w-12')}><Building2 className="h-5 w-5 text-fg-muted" /></span>
              : <FaceAvatar name={r.name} url={r.photo} size={first ? 'lg' : 'md'} className="!rounded-full" />}
            <p className={cx('mt-2 line-clamp-2 min-h-[2.5em] w-full break-words text-center leading-tight text-fg', first ? 'text-sm font-bold' : 'text-xs font-semibold')}>{r.name}{r.mine && !r.site ? ' (you)' : ''}</p>
            <div className={cx('mt-2 flex w-full flex-col items-center justify-start rounded-t-xl pt-3', first ? 'h-36 bg-[var(--tt-primary)] text-[var(--tt-on-primary)]' : cx('border border-b-0 border-line bg-bg-subtle text-fg', i === 0 ? 'h-28' : 'h-24'))}>
              <span className="text-2xl font-extrabold leading-none tabular-nums">{r.score}</span>
              <span className="mt-1 text-[11px] font-medium opacity-70">{unit}</span>
              <span className="mt-2 text-xs font-bold opacity-80">{ordinal(r.rank)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

function SiteParts({ s }: { s: LbSite }) {
  if (!s.parts) return null;
  return (
    <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-4">
      {PART_MAX.map(([key, label, max]) => (
        <div key={key}>
          <dt className="flex justify-between gap-1 text-[11px] text-fg-muted"><span>{label}</span><span className="tabular-nums">{s.parts![key]}/{max}</span></dt>
          <dd aria-hidden className="mt-1 h-1.5 overflow-hidden rounded-full bg-bg-subtle"><span className="block h-full rounded-full bg-[var(--tt-primary)]" style={{ width: `${(s.parts![key] / max) * 100}%` }} /></dd>
        </div>
      ))}
    </dl>
  );
}

function You({ board, me }: { board: 'raisers' | 'completers'; me: LbMe<LbRaiser> | LbMe<LbCompleter> }) {
  const what = (n: number) => (board === 'raisers' ? `Raise ${plural(n, 'more issue')}` : `Finish ${n} more on time`);
  const line = !me.next ? 'You are on top. Keep it up.' : `${what(me.next.need)} to ${me.next.rank ? `reach ${ordinal(me.next.rank)}` : 'get on the board'}.`;
  const overdue = board === 'completers' ? (me as LbMe<LbCompleter>).overdue || 0 : 0;
  return (
    <div className="flex items-center gap-4 rounded-xl bg-[var(--tt-primary)] px-4 py-3 text-[var(--tt-on-primary)]">
      <Trophy aria-hidden className="h-7 w-7 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold sm:text-base">{me.rank ? `You are ${ordinal(me.rank)}` : 'You are not on the board yet'}</p>
        <p className="text-xs opacity-80 sm:text-sm">{line}{overdue > 0 ? ` You have ${overdue} overdue.` : ''}</p>
      </div>
      <p className="shrink-0 text-right text-xl font-extrabold tabular-nums">{me.points}<span className="block text-[11px] font-medium opacity-70">points</span></p>
    </div>
  );
}

/** Top raisers, top completers and best sites of Quality or Safety: the person's own site first, then every site. */
export function LeaderboardPage() {
  const asked = useSearchParams().get('part');
  const [picked, setPart] = React.useState<QsPart | null>(asked === 'quality' || asked === 'safety' ? asked : null);
  const [period, setPeriod] = React.useState<LbPeriod>('week');
  const [site, setSite] = React.useState<number | 'all' | null>(null);
  const [pickedBoard, setBoard] = React.useState<Board>('raisers');
  const part = picked ?? 'quality';
  const { data, loading, error } = useAsync(() => leaderboard(part, period, site), [part, period, site]);

  const boards = BOARDS.filter((b) => b.value !== 'sites' || data?.all_sites !== false);
  const board: Board = boards.some((b) => b.value === pickedBoard) ? pickedBoard : 'raisers';
  const rows: Row[] = !data ? [] : board === 'raisers'
    ? data.raisers.items.map((r) => ({ id: r.id, rank: r.rank, name: r.name, photo: r.photo_url, score: r.points, note: `${r.raised} raised`, mine: r.is_me }))
    : board === 'completers'
      ? data.completers.items.map((r) => ({ id: r.id, rank: r.rank, name: r.name, photo: r.photo_url, score: r.points, note: doneNote(r), mine: r.is_me }))
      : (data.sites?.ranked || []).map((s) => ({ id: s.id, rank: s.rank!, name: s.name, photo: null, score: s.score!, note: `${s.raised} raised · ${s.done} done · ${s.overdue} overdue`, mine: s.is_mine, site: s }));
  const unit = board === 'sites' ? 'out of 100' : 'points';
  const me = data && board !== 'sites' ? data[board].me : null;
  const waiting = board === 'sites' ? data?.sites?.not_ranked || [] : [];
  // The podium already says it all for the first three people; a site keeps its line for the four parts of its score.
  const list = board === 'sites' ? rows : rows.slice(3);

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title={<><Trophy className="h-5 w-5" />Leaderboard</>} subtitle="Find problems, fix them on time, move up"
        actions={(
          <>
            {(data?.parts.length ?? 2) > 1 && <SegmentedControl<QsPart> fitText value={data?.part ?? part} onChange={setPart} options={(['quality', 'safety'] as QsPart[]).map((p) => ({ value: p, label: PARTS[p].title }))} />}
            <SegmentedControl<LbPeriod> fitText value={period} onChange={setPeriod} options={PERIODS} />
          </>
        )}>
        <div className="flex flex-wrap items-center gap-2">
          <SegmentedControl<Board> fitText value={board} onChange={setBoard} options={boards} />
          {board !== 'sites' && data && (data.sites_pick.length > 1 || data.all_sites) && (
            <SearchableFilterDropdown label="Site" allLabel="All sites" hideAll={!data.all_sites} value={data.site_id}
              options={data.sites_pick.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => setSite(v ?? 'all')} />
          )}
        </div>
      </PageHead>

      {error && <p className="text-sm text-[var(--tt-danger)]">{error}</p>}
      {loading && !data ? <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div> : data && !error && (
        <div className={cx('space-y-3 transition-opacity', loading && 'opacity-60')}>
          {me && <You board={board as 'raisers' | 'completers'} me={me} />}
          <section className="overflow-hidden rounded-xl border border-line bg-surface">
            {rows.length ? (
              <>
                <Podium rows={rows} unit={unit} />
                <ul className="divide-y divide-line border-t border-line">
                  {list.map((r) => (
                    <li key={r.id} className={cx('px-4 py-3', r.mine && 'bg-bg-subtle')}>
                      <div className="flex items-center gap-3">
                        <span className="w-7 shrink-0 text-center text-sm font-bold tabular-nums text-fg-muted">{r.rank}</span>
                        {!r.site && <FaceAvatar name={r.name} url={r.photo} className="!rounded-full" />}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-fg">{r.name}{r.mine && <span className="ml-1.5 text-xs font-medium text-fg-muted">{r.site ? 'your site' : 'you'}</span>}</p>
                          <p className="truncate text-xs text-fg-muted">{r.note}</p>
                        </div>
                        <span className="shrink-0 text-base font-extrabold tabular-nums text-fg">{r.score}</span>
                      </div>
                      {r.site && <div className="pl-10"><SiteParts s={r.site} /></div>}
                    </li>
                  ))}
                </ul>
              </>
            ) : board === 'sites' && !data.sites ? (
              <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="Sites are compared over 7 or 30 days" description="One day says too little about a site. Pick 7 days or 30 days." />
            ) : (
              <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title={board === 'sites' ? 'No site is ranked yet' : 'The first place is free'}
                description={board === 'raisers' ? 'Raise an issue to take it.' : board === 'completers' ? 'Finish a job on time to take it.' : 'A site needs enough reporting and some finished work.'} />
            )}
          </section>
          {waiting.length > 0 && (
            <section className="rounded-xl border border-line bg-surface">
              <h2 className="border-b border-line px-4 py-2.5 text-xs font-semibold text-fg sm:text-[13px]">Your sites not ranked yet</h2>
              <ul className="divide-y divide-line">
                {waiting.map((s) => (
                  <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 px-4 py-2.5 text-sm">
                    <span className="font-semibold text-fg">{s.name}</span>
                    <span className="text-xs text-fg-muted">{REASON[s.reason!]}{s.reason === 'low_reporting' ? `: ${s.raised} raised, target ${s.target}` : ''}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
          <p className="px-1 text-xs text-fg-muted">{HOW[board]}</p>
        </div>
      )}
    </div>
  );
}
