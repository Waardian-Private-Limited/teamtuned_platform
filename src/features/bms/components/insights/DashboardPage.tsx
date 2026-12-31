'use client';

import React from 'react';
import Link from 'next/link';
import { RotateCw } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead } from '@/features/performance/components/ui';
import { LeaderboardButton } from '@/features/quality-safety/components/LeaderboardButton';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { num, shortDate } from '@/features/quality-safety/utils/qs.utils';
import { useBmsSites } from '../../hooks/useBmsSites';
import { useBmsParts, type BmsParts } from '../../hooks/useBmsParts';
import * as api from '../../api/insights.api';
import type { CaseStats, Dashboard, MoneySide } from '../../api/insights.api';
import { DIRECTION_LABEL, inr, pctText, qtyText } from '../../constants/commercial.constants';
import { WEAK_FTR_PCT } from '../../constants/insights.constants';
import { AgeingBar, CountList, PctBar, PeriodPicker, Section, SiteFilter, Stat, useInsightsFilters } from './parts';

const caseAgeing = (s: CaseStats) => [
  { label: '0–3 days', value: s.ageing.d0_3 }, { label: '4–7', value: s.ageing.d4_7 }, { label: '8–15', value: s.ageing.d8_15 }, { label: 'Over 15', value: s.ageing.d15_plus },
];
const moneyAgeing = (m: MoneySide) => [
  { label: '0–30 days', value: m.ageing.d0_30 }, { label: '31–60', value: m.ageing.d31_60 }, { label: '61–90', value: m.ageing.d61_90 }, { label: '90+', value: m.ageing.d90_plus },
];
const hours = (v: number | null) => (v === null ? '—' : `${num(v)} h`);
const days = (v: number | null) => (v === null ? '—' : `${num(v)} d`);

/** Builds a register link with the site (when one is picked) and any extra filters (an extra `site` wins). */
function useLinks(siteId: number | null) {
  const base = useQsBase();
  return (path: string, extra: Record<string, string | number | null | undefined> = {}) => {
    const q = new URLSearchParams();
    if (siteId) q.set('site', String(siteId));
    for (const [k, v] of Object.entries(extra)) if (v !== null && v !== undefined && v !== '') q.set(k, String(v));
    const s = q.toString();
    return `${base}/${path}${s ? `?${s}` : ''}`;
  };
}
type LinkFn = ReturnType<typeof useLinks>;

function SitesSection({ d, link }: { d: Dashboard; link: LinkFn }) {
  if (!d.sites.length) return null;
  return (
    <Section title="Site progress" note="from approved inspections">
      <ul className="space-y-2">
        {d.sites.map((s) => (
          <li key={s.id}>
            <Link href={link('progress', { site: s.id })}
              className="grid grid-cols-[minmax(0,12rem)_1fr_4rem] items-center gap-3 rounded-md px-1 py-1 transition-colors hover:bg-bg-subtle">
              <span className="truncate text-xs font-semibold text-fg sm:text-[13px]" title={s.name}>{s.name}</span>
              {s.pct === null ? <span className="text-[11px] text-fg-muted">Pick this site to see its %</span> : <PctBar pct={s.pct} />}
              <span className="text-right text-xs font-bold tabular-nums text-fg sm:text-[13px]">{pctText(s.pct)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

function InspectionsSection({ d, link }: { d: Dashboard; link: LinkFn }) {
  const i = d.inspections;
  if (!i) return null;
  const all = (extra: Record<string, string> = {}) => link('inspections', { view: 'all', ...extra });
  return (
    <Section title="Inspections" href={all()} linkLabel="Inspections">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="rounded-lg border border-line p-3">
          <Link href={all({ status: 'active' })} className="-m-1 block rounded-md p-1 transition-colors hover:bg-bg-subtle">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-muted">Waiting now</p>
            <p className="mt-1 text-4xl font-extrabold leading-none tabular-nums text-fg">{i.waiting.total}</p>
          </Link>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center">
            {([['Open', i.waiting.open, 'open'], ['Submitted', i.waiting.submitted, 'submitted'], ['Sign-off', i.waiting.signoff, 'signoff']] as const).map(([l, v, st]) => (
              <Link key={l} href={all({ status: st })} className="rounded-md bg-bg-subtle px-1 py-1.5 transition-colors hover:bg-line/60">
                <span className="block text-[10px] font-semibold text-fg-muted">{l}</span>
                <span className="block text-sm font-bold tabular-nums text-fg">{v}</span>
              </Link>
            ))}
          </div>
        </div>
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
            <Stat label="Raised" value={i.raised} sub="in the period" />
            <Stat label="Approved" value={i.approved} sub={i.rejected ? `${i.rejected} rejected` : undefined} />
            <Stat label="First time right" value={pctText(i.first_time_right_pct)} weak={i.first_time_right_pct !== null && i.first_time_right_pct < WEAK_FTR_PCT} sub="of approved" />
            <Stat label="Sent back" value={i.sent_back} />
            <Stat label="Hours to approve" value={hours(i.avg_hours_to_approve)} sub="average" />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <CountList title="Most waiting by contractor" rows={i.waiting_by_party} empty="Nothing waiting" />
            <CountList title="Most waiting by place" rows={i.waiting_by_place} empty="Nothing waiting" />
          </div>
        </div>
      </div>
    </Section>
  );
}

function ConcreteSection({ d, link }: { d: Dashboard; link: LinkFn }) {
  const c = d.concrete;
  if (!c) return null;
  return (
    <Section title="Concrete" note="pours in the period" href={link('pours')} linkLabel="Pours">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
        <Stat label="Pours" value={c.pours} />
        <Stat label="Concrete" value={`${qtyText(c.m3)} m³`} />
        <Stat label="On hold" value={c.on_hold} weak={c.on_hold > 0} />
        <Stat label="Cube pass" value={pctText(c.cube_pass_pct)} weak={c.cube_failed > 0} sub={c.cube_results ? `${c.cube_failed} of ${c.cube_results} failed` : 'No results yet'} />
        <Stat label="Curing done" value={pctText(c.curing_complete_pct)} sub="pours past curing time" />
      </div>
    </Section>
  );
}

function CaseBlock({ title, s, href }: { title: string; s: CaseStats; href: (extra?: Record<string, string>) => string }) {
  return (
    <div className="min-w-0 space-y-2.5 rounded-lg border border-line p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-fg sm:text-[13px]">{title}</p>
        <Link href={href()} className="text-[11px] font-semibold text-fg underline-offset-2 hover:underline">Open</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Open" value={s.open} href={href({ status: 'active' })} />
        <Stat label="Overdue" value={s.overdue} weak={s.overdue > 0} href={href({ overdue: '1' })} />
        <Stat label="Raised" value={s.raised} sub="in the period" />
        <Stat label="Closed" value={s.closed} sub={s.avg_close_days === null ? 'in the period' : `avg ${days(s.avg_close_days)} to close`} href={href({ status: 'closed' })} />
      </div>
      <div>
        <p className="mb-1 text-[11px] font-semibold text-fg-muted">How long open ones have waited</p>
        <AgeingBar buckets={caseAgeing(s)} />
      </div>
    </div>
  );
}

function QualitySection({ d, link }: { d: Dashboard; link: LinkFn }) {
  const q = d.quality;
  if (!q) return null;
  return (
    <Section title="Quality" note="open and overdue as of today">
      <div className="grid gap-3 xl:grid-cols-2">
        <CaseBlock title="NCR" s={q.ncr} href={(e) => link('quality/ncr', { view: 'all', ...e })} />
        <CaseBlock title="Snags" s={q.snag} href={(e) => link('quality/snags', { view: 'all', ...e })} />
      </div>
    </Section>
  );
}

function SafetySection({ d, link, from, to, parts }: { d: Dashboard; link: LinkFn; from: string; to: string; parts: BmsParts }) {
  const s = d.safety;
  if (!s) return null;
  // Permits, toolbox talks and documents are parts of their own: their cards show only when the organization has them.
  const extras = [parts.permits, parts.permits, parts.documents].filter(Boolean).length;
  const permits = (state: string) => link('safety/permits', { state });
  return (
    <Section title="Safety">
      <div className="grid gap-3 lg:grid-cols-[minmax(0,15rem)_1fr]">
        <div className="flex flex-col justify-center rounded-lg border border-line p-3">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-fg-muted">Days since a serious incident</p>
          {s.days_since_serious_incident === null
            ? <p className="mt-2 text-lg font-extrabold leading-tight text-fg">No serious incident yet</p>
            : <p className="mt-1 text-5xl font-extrabold leading-none tabular-nums text-fg">{s.days_since_serious_incident}</p>}
          <p className="mt-2 text-[11px] text-fg-muted">Lost time injury or fatal</p>
        </div>
        <div className="grid gap-3 xl:grid-cols-2">
          <div className="min-w-0 space-y-2.5">
            <CaseBlock title="Safety observations" s={s.observations} href={(e) => link('safety/observations', { view: 'all', ...e })} />
            <CaseBlock title="NCR" s={s.ncr} href={(e) => link('safety/ncr', { view: 'all', ...e })} />
          </div>
          <div className="min-w-0 space-y-2.5">
            <CaseBlock title="Incidents and near misses" s={s.incidents} href={(e) => link('safety/incidents', { view: 'all', ...e })} />
            <div className="rounded-lg border border-line p-3">
              <CountList title="Incidents by type" rows={s.incidents.by_category} empty="None in the period" />
            </div>
          </div>
        </div>
      </div>
      {extras > 0 && (
      <div className={cx('grid gap-3', extras === 3 ? 'md:grid-cols-3' : extras === 2 ? 'md:grid-cols-2' : '')}>
        {parts.permits && (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-bold text-fg">Permits</p>
            <Link href={link('safety/permits')} className="text-[11px] font-semibold text-fg underline-offset-2 hover:underline">Open</Link>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Stat label="Waiting" value={s.permits.waiting} href={permits('requested')} />
            <Stat label="Active" value={s.permits.active} href={permits('active')} />
            <Stat label="Time over" value={s.permits.expired_open} weak={s.permits.expired_open > 0} sub="not closed" href={permits('expired')} />
          </div>
        </div>
        )}
        {parts.permits && (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-bold text-fg">Toolbox talks</p>
            <Link href={link('safety/toolbox-talks', { from, to })} className="text-[11px] font-semibold text-fg underline-offset-2 hover:underline">Open</Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Talks" value={s.toolbox.talks} sub="in the period" />
            <Stat label="People" value={s.toolbox.people} sub="attended" />
          </div>
        </div>
        )}
        {parts.documents && (
        <div className="space-y-2 rounded-lg border border-line p-3">
          <div className="flex items-baseline justify-between gap-2">
            <p className="text-xs font-bold text-fg">Documents</p>
            <Link href={link('documents')} className="text-[11px] font-semibold text-fg underline-offset-2 hover:underline">Open</Link>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Stat label="Ending soon" value={s.documents.expiring} href={link('documents', { state: 'expiring' })} />
            <Stat label="Ended" value={s.documents.expired} weak={s.documents.expired > 0} href={link('documents', { state: 'expired' })} />
          </div>
        </div>
        )}
      </div>
      )}
    </Section>
  );
}

function MoneyCard({ title, m, href }: { title: string; m: MoneySide; href: (extra?: Record<string, string>) => string }) {
  return (
    <div className="min-w-0 space-y-2.5 rounded-lg border border-line p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs font-bold text-fg sm:text-[13px]">{title}<span className="font-normal text-fg-muted"> · {m.bills} bills</span></p>
        <Link href={href()} className="text-[11px] font-semibold text-fg underline-offset-2 hover:underline">Bills</Link>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        <Stat label="Net" value={inr(m.net)} sub={`gross ${inr(m.gross)}`} />
        <Stat label="Paid" value={inr(m.paid)} />
        <Stat label="Due" value={inr(m.due)} href={href({ status: 'open' })} />
        <Stat label="Retention left" value={inr(m.retention_left)} />
        <Stat label="Bills waiting" value={m.waiting} sub="submitted" href={href({ status: 'submitted' })} />
      </div>
      <div>
        <p className="mb-1 text-[11px] font-semibold text-fg-muted">Due, by days since the bill date</p>
        <AgeingBar buckets={moneyAgeing(m)} format={inr} />
      </div>
    </div>
  );
}

function MoneySection({ d, link }: { d: Dashboard; link: LinkFn }) {
  const m = d.money;
  if (!m) return null;
  return (
    <Section title="Money" note="approved, certified and paid bills">
      <div className="grid gap-3 xl:grid-cols-2">
        <MoneyCard title={`Receivable (${DIRECTION_LABEL.receivable.toLowerCase()})`} m={m.receivable} href={(e) => link('bills', { dir: 'receivable', ...e })} />
        <MoneyCard title={`Payable (${DIRECTION_LABEL.payable.toLowerCase()})`} m={m.payable} href={(e) => link('bills', { dir: 'payable', ...e })} />
      </div>
    </Section>
  );
}

/**
 * BMS dashboard: one screen for every site the person reaches (or one site) over a period. Sites and progress,
 * inspections and concrete for everyone at BMS; Quality, Safety and Money only with their rights (the server sends
 * null for a section the person may not see, and it is left out). Cards open the registers with the site filter.
 */
export function BmsDashboardPage() {
  const f = useInsightsFilters();
  const link = useLinks(f.siteId);
  // Sections of BMS parts the organization does not have are left out (the server may still send their numbers).
  const parts = useBmsParts();
  const meta = useBmsSites();
  const sites = meta.data?.sites || [];
  const q = { site_id: f.siteId, from: f.from, to: f.to };
  const res = useAsync(() => api.dashboard(q), [f.siteId, f.from, f.to], f.valid);
  const d = res.data;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="BMS dashboard" subtitle={d ? `${shortDate(d.period.from)} to ${shortDate(d.period.to)}` : 'How the sites are doing'}
        actions={<><LeaderboardButton /><Btn variant="secondary" icon={RotateCw} loading={res.loading} disabled={!f.valid} onClick={() => void res.refetch()}>Refresh</Btn></>}>
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <div className="flex flex-wrap items-start gap-3">
          <SiteFilter sites={sites} value={f.siteId} loading={meta.loading} onChange={f.setSite} />
          <PeriodPicker f={f} />
        </div>
      </PageHead>

      {res.error && <p className="px-1 text-sm text-[var(--tt-danger)]">{res.error}</p>}
      {!meta.loading && !sites.length && !meta.error && (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites assigned to you" description="Ask your admin to add you to a site." />
        </div>
      )}
      {!d && res.loading && (
        <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-40 animate-pulse rounded-xl bg-bg-subtle" />)}</div>
      )}
      {d && (
        <div className={cx('flex flex-col gap-3 transition-opacity', res.loading && 'opacity-70')}>
          <SitesSection d={d} link={link} />
          {parts.inspections && <InspectionsSection d={d} link={link} />}
          {parts.concrete && <ConcreteSection d={d} link={link} />}
          <QualitySection d={d} link={link} />
          <SafetySection d={d} link={link} from={d.period.from} to={d.period.to} parts={parts} />
          {parts.commercial && <MoneySection d={d} link={link} />}
        </div>
      )}
    </div>
  );
}
