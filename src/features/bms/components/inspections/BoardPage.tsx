'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check, Lock, Plus, RotateCw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead } from '@/features/performance/components/ui';
import { Field } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/inspections.api';
import type { BoardStage, BoardState } from '../../api/inspections.api';
import { BOARD_LABEL } from '../../constants/inspections.constants';
import { PickOne } from '../ui';
import { RaiseInspectionDrawer, type RaisePreset } from './RaiseInspectionDrawer';

/** One place's state of one stage (or one pour of it): open it, raise it, or read why it waits. */
function Cell({ s, title, onOpen, onRaise }: { s: BoardState; title?: string; onOpen: (id: number) => void; onRaise: () => void }) {
  const head = title && <span className="block text-[11px] font-semibold opacity-80">{title}</span>;
  if (s.state === 'can_raise') {
    return (
      <div className="flex min-h-[4.5rem] min-w-[9rem] flex-1 flex-col justify-between gap-2 rounded-lg border border-dashed border-fg/60 bg-surface p-2.5">
        <span>{head}<span className="block text-xs font-semibold text-fg">{BOARD_LABEL.can_raise}</span></span>
        <Btn size="sm" icon={Plus} onClick={onRaise} className="h-10 w-full">Raise</Btn>
        {s.last_rejected && <button type="button" onClick={() => onOpen(s.last_rejected!.inspection_id)} className="text-left text-[11px] text-fg-muted underline-offset-2 hover:underline">Last: {s.last_rejected.number} rejected</button>}
      </div>
    );
  }
  if (s.state === 'blocked') {
    return (
      <div className="flex min-h-[4.5rem] min-w-[9rem] flex-1 flex-col gap-1 rounded-lg border border-line bg-bg-subtle p-2.5 text-fg-muted">
        {head}
        <span className="flex items-center gap-1 text-xs font-semibold"><Lock className="h-3.5 w-3.5" />{BOARD_LABEL.blocked}</span>
        {s.message && <span className="text-[11px] leading-snug">{s.message}</span>}
        {s.last_rejected && <button type="button" onClick={() => onOpen(s.last_rejected!.inspection_id)} className="text-left text-[11px] underline-offset-2 hover:underline">Last: {s.last_rejected.number} rejected</button>}
      </div>
    );
  }
  return (
    <button type="button" onClick={() => s.inspection_id && onOpen(s.inspection_id)}
      className={cx('flex min-h-[4.5rem] min-w-[9rem] flex-1 flex-col items-start justify-between gap-1 rounded-lg border p-2.5 text-left transition-opacity hover:opacity-90',
        s.state === 'approved' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
        s.state === 'open' && 'border-2 border-fg bg-surface text-fg',
        s.state === 'submitted' && 'border-line bg-bg-subtle text-fg',
        s.state === 'signoff' && 'border-dashed border-fg/60 bg-bg-subtle text-fg')}>
      {head}
      <span className="flex items-center gap-1 text-xs font-semibold">
        {s.state === 'approved' && <Check className="h-3.5 w-3.5" />}
        {s.state === 'open' ? 'Open · to inspect' : BOARD_LABEL[s.state]}
      </span>
      {s.number && <span className="text-[11px] tabular-nums opacity-80">{s.number}</span>}
    </button>
  );
}

function StageRow({ s, onOpen, onRaise }: { s: BoardStage; onOpen: (id: number) => void; onRaise: (zone: string | null) => void }) {
  const tags = [s.hold_point && 'Hold point: next stages wait', s.per === 'pour' && 'Per pour', s.signoff !== 'none' && `Sign-off ${s.signoff}`].filter(Boolean) as string[];
  return (
    <li className="grid gap-2 py-3 md:grid-cols-[14rem_1fr] md:items-start">
      <div className="min-w-0">
        <p className="text-sm font-semibold text-fg">{s.name}</p>
        {tags.length > 0 && <p className="text-[11px] text-fg-muted">{tags.join(' · ')}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        {s.pours ? s.pours.map((p) => <Cell key={p.zone} s={p} title={p.zone} onOpen={onOpen} onRaise={() => onRaise(p.zone)} />)
          : s.state ? <Cell s={s as BoardState} onOpen={onOpen} onRaise={() => onRaise(null)} /> : null}
      </div>
    </li>
  );
}

/**
 * The site board: pick a site, a tower or area and a level; every stage of the workflows it uses shows where it stands:
 * approved, waiting for approval, waiting for the client's sign-off, open, can be raised (with Raise), or blocked and why.
 * Pour stages show one cell per pour. The place is kept in the address, so going back returns here.
 */
export function BoardPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const base = useQsBase();
  const siteId = Number(params.get('site')) || null;
  const locationId = params.get('loc') || null;
  const level = params.get('level') || null;
  const [preset, setPreset] = React.useState<RaisePreset | null>(null);

  const go = (next: { site?: number | null; loc?: string | null; level?: string | null }) => {
    const q = new URLSearchParams();
    const v = { site: siteId, loc: locationId, level, ...next };
    if (v.site) q.set('site', String(v.site));
    if (v.loc) q.set('loc', v.loc);
    if (v.level) q.set('level', v.level);
    router.replace(`${pathname}${q.toString() ? `?${q}` : ''}`, { scroll: false });
  };

  const meta = useAsync(() => api.meta(siteId), [siteId]);
  const sites = meta.data?.sites || [];
  React.useEffect(() => { if (!siteId && sites.length === 1) go({ site: sites[0].id }); }, [siteId, sites.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const locations = meta.data?.site?.id === siteId ? meta.data?.layout.locations || [] : [];
  const loc = locations.find((l) => l.id === locationId) || null;
  React.useEffect(() => { if (siteId && !locationId && locations.length === 1) go({ loc: locations[0].id }); }, [siteId, locationId, locations.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const needsLevel = Boolean(loc?.levels.length);
  const ready = Boolean(siteId && loc && (!needsLevel || (level && loc.levels.includes(level))));
  const board = useAsync(() => api.board({ site_id: siteId!, location_id: locationId!, level: needsLevel ? level : null }), [siteId, locationId, level, needsLevel], ready);
  const open = (id: number) => router.push(`${base}/inspections/${id}`);
  const raise = (stageId: number, zone: string | null) => setPreset({ siteId: siteId!, locationId: locationId!, level: needsLevel ? level : null, stageId, zone });

  const flows = board.data?.workflows || [];
  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title={<><Link href={`${base}/inspections`} aria-label="Back to inspections" className="rounded-lg p-1 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>Site board</>}
        subtitle="Pick a place to see every stage of its work"
        actions={ready ? <Btn variant="secondary" icon={RotateCw} loading={board.loading} onClick={() => void board.refetch()}>Refresh</Btn> : undefined}>
        <div className="space-y-4">
          {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
          {sites.length > 1 && (
            <Field label="Site">
              <PickOne<number> label="Site" value={siteId} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => go({ site: v, loc: null, level: null })} />
            </Field>
          )}
          {siteId && (meta.loading && meta.data?.site?.id !== siteId ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
            : locations.length ? (
              <Field label="Tower or area">
                <PickOne<string> label="Tower or area" value={locationId} placeholder="Pick the tower or area" options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => go({ loc: v, level: null })} />
              </Field>
            ) : <p className="text-xs text-fg-muted">This site has no towers or areas yet. Add them in BMS settings › Site setup.</p>)}
          {loc && needsLevel && (
            <Field label="Level">
              <PickOne<string> label="Level" value={level} many={40} placeholder="Pick the level" options={loc.levels.map((l) => ({ value: l, label: l }))} onChange={(v) => go({ level: v })} />
            </Field>
          )}
        </div>
      </PageHead>

      {!siteId && !meta.loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site to start.</p>}
      {ready && (board.error ? <p className="text-sm text-[var(--tt-danger)]">{board.error}</p>
        : board.loading && !board.data ? <div className="h-64 animate-pulse rounded-xl bg-bg-subtle" />
          : !flows.length ? (
            <div className="rounded-xl border border-line bg-surface">
              <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No work set up here"
                description="Switch on the workflows this site uses in BMS settings › Site setup › Work & approvals." />
            </div>
          ) : flows.map((w) => (
            <Card key={w.id} title={<span className={cx(board.loading && 'opacity-60')}>{w.name}</span>} note={[board.data?.location.name, board.data?.level].filter(Boolean).join(' · ')}>
              <ul className="divide-y divide-line/60">
                {w.stages.map((s) => <StageRow key={s.id} s={s} onOpen={open} onRaise={(zone) => raise(s.id, zone)} />)}
              </ul>
            </Card>
          )))}

      <RaiseInspectionDrawer open={Boolean(preset)} preset={preset} onClose={() => setPreset(null)}
        onDone={() => { setPreset(null); void board.refetch(); }} />
    </div>
  );
}
