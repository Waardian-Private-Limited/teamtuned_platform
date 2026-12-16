'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { formatDateTime } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/concrete.api';
import type { PourDetail } from '../../api/concrete.api';
import { m3, n2 } from '../../constants/concrete.constants';
import { CubesSection } from './CubesSection';
import { CuringSection } from './CuringSection';
import { Box, Fact, PourStatusPill, ReasonDialog, type ReasonKind } from './parts';
import { FinishDrawer, TrucksSection } from './TrucksSection';

const NO_LABS: { id: number; name: string }[] = [];

/** A failed cube test: why the pour is on hold, its NCR, and Release for the Quality manager. Released holds stay as history. */
function HoldBox({ pour, base, onRelease }: { pour: PourDetail; base: string; onRelease: () => void }) {
  const h = pour.hold!;
  const open = !h.released;
  return (
    <section className={open ? 'rounded-xl border border-[var(--tt-danger)]/50 bg-[var(--tt-danger-soft)] p-3.5 sm:p-4' : 'rounded-xl border border-line bg-surface p-3.5 sm:p-4'}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className={open ? 'text-sm font-bold text-[var(--tt-danger)]' : 'text-sm font-bold text-fg'}>{open ? 'On hold: cube test failed' : 'Hold released'}</p>
          <p className="text-xs text-fg">
            {h.set} · {h.age}-day average <span className="font-semibold tabular-nums">{n2(h.average)}</span> N/mm², needed <span className="font-semibold tabular-nums">{n2(h.target)}</span>
          </p>
          {h.case_id && <Link href={`${base}/case/${h.case_id}`} className="inline-block text-xs font-semibold text-fg underline underline-offset-2">Open {h.case_number || 'NCR'}</Link>}
          {h.released && <p className="text-xs text-fg-muted">Released {formatDateTime(h.released.at)}: <span className="text-fg">{h.released.reason}</span></p>}
        </div>
        {open && pour.can.release && <Btn icon={ShieldCheck} onClick={onRelease} className="h-10 px-4">Release</Btn>}
      </div>
    </section>
  );
}

/**
 * One pour: where, grade, quantity and times; a hold after a failed cube test; the trucks (add, send back, take back,
 * finish); the cube sets and results; and curing day by day.
 */
export function PourPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: pour, loading, error, setData } = useAsync(() => api.get(id), [id]);
  const siteId = pour?.site.id ?? null;
  const meta = useAsync(() => api.meta(siteId), [siteId], Boolean(siteId));
  const [finishing, setFinishing] = React.useState(false);
  const [reason, setReason] = React.useState<ReasonKind | null>(null);
  const settings = meta.data?.settings ?? null;
  const done = (d: PourDetail) => setData(d);

  if (loading && !pour) {
    return (
      <div className="space-y-3">
        <div className="h-28 animate-pulse rounded-xl bg-bg-subtle" />
        <div className="h-64 animate-pulse rounded-xl bg-bg-subtle" />
      </div>
    );
  }
  if (error || !pour) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Pour not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const can = pour.can;
  const live = pour.status === 'pouring';

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Link href={`${base}/pours`} aria-label="Back to pours" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{pour.number}</h1>
              <PourStatusPill status={pour.status} />
            </div>
            <p className="text-sm text-fg"><span className="font-semibold">{pour.place}</span><span className="text-fg-muted"> · {pour.site.name}</span></p>
            <p className="text-sm text-fg">
              <span className="font-bold">{pour.grade}</span>
              <span className="text-fg-muted"> · </span>
              <span className="font-semibold tabular-nums">{m3(pour.actual_m3)}</span><span className="text-fg-muted"> of {m3(pour.planned_m3)} m³ planned</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 lg:justify-end">
          {live && can.finish && <Btn icon={CheckCircle2} onClick={() => setFinishing(true)} className="h-10 px-4">Finish</Btn>}
          {live && can.cancel && <Btn variant="secondary" icon={XCircle} onClick={() => setReason('cancel')} className="h-10">Cancel pour</Btn>}
        </div>
      </header>

      {pour.hold && <HoldBox pour={pour} base={base} onRelease={() => setReason('release')} />}
      {pour.status === 'cancelled' && pour.cancel_reason && <Box title="Cancelled"><p className="whitespace-pre-wrap text-sm text-fg">{pour.cancel_reason}</p></Box>}

      <Box title="Details">
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3 lg:grid-cols-4">
          <Fact label="Supplier">{pour.supplier?.name || '—'}</Fact>
          <Fact label="Contractor">{pour.party?.name || '—'}</Fact>
          <Fact label="Started">{formatDateTime(pour.started_at)}</Fact>
          <Fact label="Finished">{pour.ended_at ? formatDateTime(pour.ended_at) : '—'}</Fact>
          {pour.pump && <Fact label="Pump">{pour.pump}</Fact>}
          <Fact label="Started by">{pour.created_by.name}</Fact>
          {pour.shortfall_reason && <div className="col-span-2 sm:col-span-3"><Fact label="Why less than planned"><span className="whitespace-pre-wrap">{pour.shortfall_reason}</span></Fact></div>}
          {pour.note && <div className="col-span-2 sm:col-span-3 lg:col-span-4"><Fact label="Note"><span className="whitespace-pre-wrap">{pour.note}</span></Fact></div>}
        </dl>
      </Box>

      <TrucksSection pour={pour} settings={settings} onChange={done} />
      <CubesSection pour={pour} settings={settings} labs={meta.data?.labs || NO_LABS} base={base} onChange={done} />
      {pour.status !== 'cancelled' && <CuringSection pour={pour} onChange={done} />}

      {can.finish && <FinishDrawer open={finishing} pour={pour} onClose={() => setFinishing(false)} onDone={(d) => { setFinishing(false); done(d); }} />}
      {reason && <ReasonDialog pour={pour} kind={reason} onClose={() => setReason(null)} onDone={(d) => { setReason(null); done(d); }} />}
    </div>
  );
}
