'use client';

import { LABOUR_ILLUSTRATIONS as ILL, LABOUR_VIEW_PERMS } from '../../constants/labour.constants';
import React, { useState } from 'react';
import { Clock, Pencil, Plus } from 'lucide-react';
import { cx } from '@/theme/tokens';
import * as api from '../../api/labour.api';
import { LP, REG_LOG_ACTIONS } from '../../constants/labour.constants';
import { useCatalog, useContractorOptions, useLabourSettings, useLabourSites } from '../../hooks/useLabourLists';
import { useLabourAccess } from '../../hooks/useLabourAccess';
import { usePagedList } from '../../hooks/usePagedList';
import type { AttendanceDay, RegularizationLog, RegularizationRequest, RemovedPunch } from '../../types/labour.types';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { APPROVAL_ACTIONS } from '../settings/RegularizationApprovals';
import { daysAgo, fmtDate, fmtTime, getOrgTimezone, titleCase, today } from '../../utils/format';
import { hajriLabel } from '../../utils/pay';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { DateFilter, FilterBar, FilterGrid, FilterSelect, Gate, ListShell, PageHeader, Pill, SearchBox, Tabs, primaryBtn, secondaryBtn, td, th, trCls } from '../shared/Primitives';
import { cascade, contractorsAtSite } from '../../utils/trades';
import { RegularizeDialog, allowedActions, hhmm, type RegPrefill } from './RegularizeDialog';

export function RegularizationPage() {
  const { enabled, canAny } = useLabourAccess();
  return <Gate enabled={enabled} allowed={canAny(LABOUR_VIEW_PERMS)} what="regularization"><Regularization /></Gate>;
}

const brief = (v: unknown): string => {
  if (v === null || v === undefined) return '—';
  if (typeof v !== 'object') return String(v);
  const o = v as Record<string, unknown>;
  const t = (x: unknown) => (typeof x === 'string' && x.includes('T') ? fmtTime(x) : x ? String(x) : '—');
  const inV = o.firstIn ?? o.inTime ?? o.in;
  const outV = o.lastOut ?? o.outTime ?? o.out;
  if (inV !== undefined || outV !== undefined) return `${t(inV)} – ${t(outV)}`;
  return JSON.stringify(v).slice(0, 80);
};

const ACTION_LABEL: Record<string, string> = Object.fromEntries(REG_LOG_ACTIONS.map((a) => [a.value, a.label]));
type Names = (kind: 'site' | 'contractor' | 'category', id: unknown) => string;

/** Before / after cells: times for corrections, the punch for a removal, where the labourer went for a move. */
function cells(r: RegularizationLog, name: Names): [string, string] {
  const before = (r.before || {}) as Record<string, unknown>;
  const after = (r.after || {}) as Record<string, unknown>;
  if (r.action === 'remove_punch' && before.removedPunch) {
    const p = before.removedPunch as RemovedPunch;
    return [`${p.type === 'in' ? 'IN' : 'OUT'} ${fmtTime(p.punchedAt)} removed${p.source ? ` (${titleCase(p.source)})` : ''}`, brief(r.after)];
  }
  if (r.action === 'set_hajri') {
    const h = (o: Record<string, unknown>) => {
      const units = o.hajri === null || o.hajri === undefined ? null : Number(o.hajri);
      const set = o.hajriOverride !== null && o.hajriOverride !== undefined;
      return units === null ? '—' : `${hajriLabel(units)} H ${set ? '(set by hand)' : '(slab table)'}`;
    };
    return [h(before), h(after)];
  }
  if (r.action === 'move') {
    const where = (o: Record<string, unknown>) => [name('site', o.siteId), name('contractor', o.contractorId), name('category', o.categoryId)].filter(Boolean).join(' · ') || '—';
    const days = typeof after.days === 'number' ? ` · ${after.days} day${after.days === 1 ? '' : 's'} moved` : '';
    return [where(before), `${where(after)}${days}`];
  }
  return [brief(r.before), brief(r.after)];
}

function Regularization() {
  const { can } = useLabourAccess();
  const settings = useLabourSettings();
  const allowed = allowedActions(settings);
  const canDo = can(LP.REGULARIZE) && allowed.length > 0;
  const [tab, setTab] = useState<'open' | 'requests' | 'audit'>('open');
  const usesApproval = Boolean(settings?.regularization.approvalLevels?.length);
  const [dialog, setDialog] = useState<RegPrefill | null>(null);
  const [version, setVersion] = useState(0);
  // Non-admins regularize only the labour of their primary site: the site filter and labourer search follow that.
  const scope = useLabourSites('regularization');
  const onlySite = !scope.all && scope.sites.length === 1 ? scope.sites[0].value : null;

  return (
    <div className="flex h-full min-h-0 flex-col gap-3">
      <PageHeader title="Regularization" description="Fix days left open or missing, with a reason on record.">
        {canDo && allowed.includes('add_attendance') && <button type="button" className={primaryBtn} onClick={() => setDialog({ action: 'add_attendance', lockAction: true })}><Plus className="h-3.5 w-3.5" aria-hidden />Add attendance</button>}
        {canDo && allowed.includes('adjust_times') && <button type="button" className={secondaryBtn} onClick={() => setDialog({ action: 'adjust_times', lockAction: true })}><Pencil className="h-3.5 w-3.5" aria-hidden />Adjust times</button>}
      </PageHeader>
      {settings && !settings.regularization.enabled && <p className="rounded-xl border border-line bg-surface px-4 py-3 text-sm text-fg-muted">Regularization is switched off in labour settings, so days can be reviewed here but not changed.</p>}
      <Tabs value={tab} onChange={setTab} tabs={[{ value: 'open', label: 'Missing OUT' }, ...(usesApproval || tab === 'requests' ? [{ value: 'requests' as const, label: 'Sent for approval' }] : []), { value: 'audit', label: 'Audit log' }]} />
      {!scope.all && scope.loaded && <p className="text-[11px] text-fg-muted sm:text-xs">{onlySite ? `Showing labour of your primary site, ${scope.sites[0].label}.` : scope.sites.length ? 'Showing labour of your sites.' : 'No site is assigned to you.'}</p>}
      {tab === 'open' && <OpenQueue key={version} sites={scope.sites} canMarkOut={can(LP.REGULARIZE) && allowed.includes('mark_out')} canAdjust={can(LP.REGULARIZE) && allowed.includes('adjust_times')} onAct={setDialog} />}
      {tab === 'requests' && <Requests key={version} sites={scope.sites} />}
      {tab === 'audit' && <AuditLog key={version} sites={scope.sites} />}
      {dialog && settings && <RegularizeDialog settings={settings} prefill={dialog} siteId={onlySite} onClose={() => setDialog(null)} onDone={() => { setDialog(null); setVersion((v) => v + 1); }} />}
    </div>
  );
}

type SiteOpt = { value: number; label: string };
interface Filters extends Record<string, unknown> { search: string; from: string; to: string; siteId: number | null; contractorId: number | null }

/** Search, dates, site and contractor: shared by the Missing OUT queue and the audit log. */
function RegFilters<F extends Filters>({ list, sites, children }: {
  list: { filters: F; searchInput: string; setSearchInput: (v: string) => void; update: (p: Partial<F>) => void }; sites: SiteOpt[]; children?: React.ReactNode;
}) {
  const contractors = useContractorOptions();
  const f = list.filters;
  return (
    <FilterBar>
      <SearchBox value={list.searchInput} onChange={list.setSearchInput} placeholder="Search name or code…" />
      <FilterGrid>
        <DateFilter label="From" value={f.from} onChange={(from) => list.update({ from } as Partial<F>)} />
        <DateFilter label="To" value={f.to} onChange={(to) => list.update({ to } as Partial<F>)} />
        {sites.length > 1 && <SearchableFilterDropdown label="Site" allLabel="All sites" value={f.siteId} options={sites} onChange={(siteId) => list.update(cascade(f, { siteId } as Partial<F>, contractors))} className="md:w-44" />}
        <SearchableFilterDropdown label="Contractor" allLabel="All contractors" value={f.contractorId} options={contractorsAtSite(contractors, f.siteId)} onChange={(contractorId) => list.update(cascade(f, { contractorId } as Partial<F>, contractors))} className="md:w-48" />
        {children}
      </FilterGrid>
    </FilterBar>
  );
}

const query = (f: Filters) => ({ search: f.search || undefined, from: f.from || undefined, to: f.to || undefined, siteId: f.siteId ?? undefined, contractorId: f.contractorId ?? undefined });
const OPEN_INITIAL: Filters = { search: '', from: daysAgo(30), to: '', siteId: null, contractorId: null };

function OpenQueue({ sites, canMarkOut, canAdjust, onAct }: { sites: SiteOpt[]; canMarkOut: boolean; canAdjust: boolean; onAct: (p: RegPrefill) => void }) {
  const list = usePagedList<AttendanceDay, Filters>((f, page, pageSize) => api.listOpenDays({ ...query(f), page, pageSize }), OPEN_INITIAL);
  const act = (d: AttendanceDay, action: 'mark_out' | 'adjust_times'): RegPrefill => ({ action, lockAction: true, labourer: { id: d.labourerId, code: d.code, name: d.name }, workDate: d.workDate, inTime: hhmm(d.firstIn), outTime: action === 'adjust_times' ? hhmm(d.lastOut) : '' });
  const buttons = (d: AttendanceDay) => d.pendingApproval ? <div className="flex justify-end"><Pill tone="warn">Waiting approval</Pill></div> : (
    <div className="flex flex-wrap justify-end gap-1.5">
      {canMarkOut && <button type="button" className={cx(primaryBtn, 'h-8')} onClick={() => onAct(act(d, 'mark_out'))}><Clock className="h-3.5 w-3.5" aria-hidden />Mark out</button>}
      {canAdjust && <button type="button" className={cx(secondaryBtn, 'h-8')} onClick={() => onAct(act(d, 'adjust_times'))}>Adjust</button>}
    </div>
  );
  return (
    <>
    <RegFilters list={list} sites={sites} />
    <ListShell loading={list.initialLoading} fetching={list.fetching} error={list.error} empty={list.rows.length === 0} hasFilters={list.hasActiveFilters} onClear={list.clear}
      emptyIllustration={ILL.regularization} emptyTitle="Nothing to fix" emptyText="Every past day has both IN and OUT." page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize}>
      <table className="hidden w-full border-separate border-spacing-0 md:table">
        <thead className="sticky top-0 z-10"><tr><th className={th}>Date</th><th className={th}>Labourer</th><th className={th}>Site</th><th className={th}>Contractor</th><th className={th}>IN</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
        <tbody>{list.rows.map((d) => (
          <tr key={d.id} className={trCls}><td className={td}>{fmtDate(d.workDate)}</td><td className={td}><div className="font-semibold text-fg">{d.name}</div><div className="text-[11px] text-fg-muted">{d.code}</div></td><td className={td}>{d.siteName || '—'}</td><td className={td}>{d.contractorName || '—'}</td><td className={td}>{fmtTime(d.firstIn)}</td><td className={td}>{buttons(d)}</td></tr>
        ))}</tbody>
      </table>
      <div className="grid gap-2 p-3 md:hidden">{list.rows.map((d) => (
        <div key={d.id} className="rounded-xl border border-line p-3"><div className="font-semibold text-fg">{d.name}</div><div className="mb-2 text-xs text-fg-muted">{fmtDate(d.workDate)} · IN {fmtTime(d.firstIn)} · {d.siteName || 'No site'}{d.contractorName ? ` · ${d.contractorName}` : ''}</div>{buttons(d)}</div>
      ))}</div>
    </ListShell>
    </>
  );
}

interface RequestFilters extends Filters { status: string; mine: string }
const REQUEST_INITIAL: RequestFilters = { search: '', from: daysAgo(30), to: '', siteId: null, contractorId: null, status: 'pending', mine: '' };
const REQUEST_STATUSES = [{ value: 'pending', label: 'Waiting' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'withdrawn', label: 'Withdrawn' }, { value: 'cancelled', label: 'Cancelled' }];
const STATUS_TONE: Record<RegularizationRequest['status'], 'neutral' | 'good' | 'bad' | 'warn' | 'dark'> = { pending: 'warn', approved: 'good', rejected: 'bad', withdrawn: 'neutral', cancelled: 'neutral' };
const ACTION_NAME: Record<string, string> = Object.fromEntries(APPROVAL_ACTIONS.map((a) => [a.value, a.label]));

/** What the correction asks for, in words. */
const changeText = (r: RegularizationRequest) => {
  if (r.action === 'set_hajri') return r.change.hajri === null || r.change.hajri === undefined ? 'Back to the slab table' : `${hajriLabel(Number(r.change.hajri))} hajri`;
  if (r.action === 'remove_punch') return 'Remove one punch';
  return [r.change.inTime && `IN ${r.change.inTime}`, r.change.outTime && `OUT ${r.change.outTime}`].filter(Boolean).join(' · ');
};

/** Corrections sent for approval: where each waits, and what was decided. The person who asked can withdraw a waiting one. */
function Requests({ sites }: { sites: SiteOpt[] }) {
  const list = usePagedList<RegularizationRequest, RequestFilters>((f, page, pageSize) => api.listRegularizationRequests({ ...query(f), status: f.status || undefined, mine: f.mine || undefined, page, pageSize }), REQUEST_INITIAL);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const f = list.filters;
  const withdraw = (r: RegularizationRequest) => setConfirm({
    title: 'Withdraw this correction?',
    body: <p className="text-sm text-fg">{ACTION_NAME[r.action]} for {r.name} on {fmtDate(r.workDate)} stops waiting for approval. Nothing changes on the day.</p>,
    cta: 'Withdraw',
    run: async () => {
      try {
        await api.withdrawApproval(r.approvalId as number);
        showSuccess('Correction withdrawn');
        list.refetch();
      } catch (e) {
        showError(messageOf(e));
      }
    },
  });
  return (
    <>
      <RegFilters list={list} sites={sites}>
        <FilterSelect label="Status" value={f.status} onChange={(status) => list.update({ status })} anyLabel="Any status" options={REQUEST_STATUSES} />
        <FilterSelect label="Asked by" value={f.mine} onChange={(mine) => list.update({ mine })} anyLabel="Anyone" options={[{ value: '1', label: 'Me' }]} />
      </RegFilters>
      <ListShell loading={list.initialLoading} fetching={list.fetching} error={list.error} empty={list.rows.length === 0} hasFilters={list.hasActiveFilters} onClear={list.clear}
        emptyIllustration={ILL.regularization} emptyTitle="Nothing sent for approval" emptyText="Corrections that need approval wait here until their last level approves." page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[48rem] border-separate border-spacing-0">
            <thead><tr><th className={th}>Day</th><th className={th}>Labourer</th><th className={th}>Correction</th><th className={th}>Reason</th><th className={th}>Asked by · when</th><th className={th}>Status</th><th className={th}><span className="sr-only">Actions</span></th></tr></thead>
            <tbody>{list.rows.map((r) => (
              <tr key={r.id} className={trCls}>
                <td className={td}>{fmtDate(r.workDate)}</td>
                <td className={td}><div className="font-semibold text-fg">{r.name}</div><div className="text-[11px] text-fg-muted">{[r.code, r.siteName, r.contractorName].filter(Boolean).join(' · ')}</div></td>
                <td className={td}><div className="font-semibold text-fg">{ACTION_NAME[r.action] || titleCase(r.action)}</div><div className="text-[11px] tabular-nums text-fg-muted">{changeText(r)}</div></td>
                <td className={`${td} max-w-[16rem]`}>{r.reason}</td>
                <td className={`${td} whitespace-nowrap`}><div className="font-semibold text-fg">{r.requestedByName || '—'}</div><div className="text-[11px] tabular-nums text-fg-muted">{exactTime(r.requestedAt)}</div></td>
                <td className={td}>
                  <Pill tone={STATUS_TONE[r.status]}>{REQUEST_STATUSES.find((x) => x.value === r.status)?.label || titleCase(r.status)}</Pill>
                  {r.level && <div className="mt-1 text-[11px] text-fg-muted">{r.level.name} ({r.level.index + 1} of {r.level.of})</div>}
                  {r.status !== 'pending' && r.decidedByName && <div className="mt-1 text-[11px] text-fg-muted">{r.decidedByName}{r.decidedAt ? ` · ${exactTime(r.decidedAt)}` : ''}</div>}
                  {r.decisionNote && <div className="mt-1 max-w-[14rem] text-[11px] text-fg">{r.decisionNote}</div>}
                </td>
                <td className={td}>{r.status === 'pending' && r.isMine && r.approvalId && <button type="button" className={cx(secondaryBtn, 'h-8')} onClick={() => withdraw(r)}>Withdraw</button>}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </ListShell>
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

interface AuditFilters extends Filters { action: string }
const AUDIT_INITIAL: AuditFilters = { search: '', from: daysAgo(30), to: today(), siteId: null, contractorId: null, action: '' };

/** Exact time of a change, to the second, on the organization's clock. */
const exactTime = (v: string) => {
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? v : d.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true, timeZone: getOrgTimezone() });
};

function AuditLog({ sites: scoped }: { sites: SiteOpt[] }) {
  const { sites } = useLabourSites();
  const contractors = useContractorOptions();
  const { categories } = useCatalog(true);
  const name: Names = (kind, id) => {
    if (id === null || id === undefined) return '';
    const n = Number(id);
    if (kind === 'site') return sites.find((s) => s.value === n)?.label || `Site ${n}`;
    if (kind === 'contractor') return contractors.find((c) => c.value === n)?.label || `Contractor ${n}`;
    return categories.find((c) => c.id === n)?.name || `Category ${n}`;
  };
  const list = usePagedList<RegularizationLog, AuditFilters>((f, page, pageSize) => api.listRegularizations({ ...query(f), action: f.action || undefined, page, pageSize }), AUDIT_INITIAL);
  const f = list.filters;
  return (
    <>
      <RegFilters list={list} sites={scoped}>
        <FilterSelect label="Action" value={f.action} onChange={(action) => list.update({ action })} anyLabel="Any action" options={REG_LOG_ACTIONS} />
      </RegFilters>
      <ListShell loading={list.initialLoading} fetching={list.fetching} error={list.error} empty={list.rows.length === 0} hasFilters={list.hasActiveFilters} onClear={list.clear}
        emptyIllustration={ILL.regularization} emptyTitle="No changes recorded" emptyText="Regularizations will appear here with who did them and why." page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize}>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[44rem] border-separate border-spacing-0">
            <thead><tr><th className={th}>Day</th><th className={th}>Labourer</th><th className={th}>Action</th><th className={th}>Before</th><th className={th}>After</th><th className={th}>Reason</th><th className={th}>Done by · when</th></tr></thead>
            <tbody>{list.rows.map((r) => { const [beforeText, afterText] = cells(r, name); return (
              <tr key={r.id} className={trCls}>
                <td className={td}>{fmtDate(r.workDate)}</td>
                <td className={td}><div className="font-semibold text-fg">{r.name}</div><div className="text-[11px] text-fg-muted">{[r.code, r.siteName, r.contractorName].filter(Boolean).join(' · ')}</div></td>
                <td className={td}><Pill>{ACTION_LABEL[r.action] || titleCase(r.action)}</Pill></td>
                <td className={`${td} tabular-nums`}>{beforeText}</td>
                <td className={`${td} tabular-nums`}>{afterText}</td>
                <td className={`${td} max-w-[16rem]`}>{r.reason}</td>
                <td className={`${td} whitespace-nowrap`}><div className="font-semibold text-fg">{r.doneByName || (r.doneBy ? `User ${r.doneBy}` : '—')}</div><div className="text-[11px] tabular-nums text-fg-muted">{exactTime(r.doneAt)}</div></td>
              </tr>
            ); })}</tbody>
          </table>
        </div>
      </ListShell>
    </>
  );
}
