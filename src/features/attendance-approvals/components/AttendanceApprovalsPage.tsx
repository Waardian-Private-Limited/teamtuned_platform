'use client';

import React from 'react';
import { Banknote, CalendarX, CalendarHeart, Clock, DoorOpen, ListChecks, MapPinCheck, Plane, SlidersHorizontal, TreePalm } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Alert } from '@/components/ui/Alert';
import { Pagination } from '@/components/ui/Pagination';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Btn } from '@/features/compensation/components/shared/Buttons';
import { RequestDrawer } from '@/features/approvals/components/RequestDrawer';
import { DelegationPanel } from '@/features/approvals/components/DelegationPanel';
import { ApproveAllButton } from '@/features/approvals/components/ApproveAllButton';
import { Skeleton } from '@/features/detailed-attendance/components/components/controls';
import { useFilterOptions } from '../hooks/useFilterOptions';
import { useQueueFilters, useRequestList, type QueueFilters } from '../hooks/useRequestList';
import { ApprovalsEmptyState } from './ApprovalsEmptyState';
import { RequestFilters } from './RequestFilters';
import { ExitApprovalsQueue } from '@/features/exits/components/ExitApprovalsQueue';
import { RequestTable, selectable } from './RequestTable';
import { useAuth } from '@/providers/auth-provider';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { bulkDecide } from '@/features/approvals/api/approvals.api';
import { showError, showSuccess } from '@/lib/toast';
import { messageOf } from '@/lib/api/errors';
import { ROW_STATUS } from '../constants/review.constants';
import type { RequestType, ReviewScope, RowStatus } from '../types/review.model';
import type { FilterOptionsDto } from '@/features/attendance-dashboard/types/dashboard.dto';

const SCOPES: ReadonlyArray<{ value: ReviewScope; label: string }> = [
  { value: 'assigned', label: 'Assigned to me' },
  { value: 'all', label: 'All requests' },
];
const COUNTED: RowStatus[] = ['pending', 'approved', 'rejected', 'cancelled', 'payroll_closed'];

/** Request types this page covers, each its own tab; `engine` is the approval type (and kind) "Approve all" sends. */
type TabValue = RequestType | 'exit';
interface TabDef { value: TabValue; label: string; noun: string; icon: typeof ListChecks; engine: { requestType: string; kind?: string } }
const TYPES: ReadonlyArray<TabDef> = [
  { value: 'regularize', label: 'Regularization', noun: 'Regularization requests', icon: ListChecks, engine: { requestType: 'regularize' } },
  { value: 'verification', label: 'Attendance review', noun: 'Attendance reviews', icon: MapPinCheck, engine: { requestType: 'verification' } },
  { value: 'leave', label: 'Leave', noun: 'Leave requests', icon: TreePalm, engine: { requestType: 'leave' } },
  { value: 'compoff', label: 'Comp-off', noun: 'Comp-off requests', icon: Clock, engine: { requestType: 'compoff', kind: 'comp_off' } },
  { value: 'extra_pay', label: 'Overtime pay', noun: 'Overtime & extra work pay requests', icon: Banknote, engine: { requestType: 'compoff', kind: 'paid' } },
  { value: 'absence_cover', label: 'Absence cover', noun: 'Absence cover requests', icon: CalendarX, engine: { requestType: 'absence_cover' } },
  { value: 'optional_holiday', label: 'Holiday', noun: 'Optional holiday requests', icon: CalendarHeart, engine: { requestType: 'optional_holiday' } },
  { value: 'exit', label: 'Exit', noun: 'Exit requests', icon: DoorOpen, engine: { requestType: 'exit_case' } },
];

/**
 * Approvals for a reviewer, one tab per request type (regularization, attendance review, leave, comp-off): the requests assigned to them
 * (waiting, and the ones they decided), and, for org admins, HR mode and holders of that type's
 * permissions, every request in their reach to follow. The server decides who may follow what and who
 * may decide; the filters only narrow it. A row opens the request with its timeline. Used both as the
 * person's own Approvals page and under Attendance.
 */
export function AttendanceApprovalsPage() {
  const [type, setType] = React.useState<TabValue>('regularize');
  const [away, setAway] = React.useState(false);
  const options = useFilterOptions();
  const shared = useQueueFilters();

  const tab = TYPES.find((t) => t.value === type)!;
  const awayButton = <Btn icon={<Plane className="h-4 w-4" />} onClick={() => setAway(true)}>Out of office</Btn>;
  const tabs = (
    <div role="tablist" aria-label="Request type" className="flex gap-1 overflow-x-auto border-b border-line tt-scroll-hidden">
      {TYPES.map((t) => (
        <button key={t.value} type="button" role="tab" aria-selected={type === t.value} onClick={() => setType(t.value)}
          className={cx('-mb-px inline-flex shrink-0 items-center gap-1.5 border-b-2 px-3 py-2 text-sm font-semibold transition-colors', type === t.value ? 'border-[var(--tt-primary)] text-fg' : 'border-transparent text-fg-muted hover:text-fg')}>
          <t.icon className="h-4 w-4" /> {t.label}
        </button>
      ))}
    </div>
  );

  return (
    <>
      {/* Scope and filters are shared by the tabs, so switching type keeps them; each list starts at page 1. */}
      {type === 'exit' ? (
        <ExitApprovalsQueue tabs={tabs} headerAction={awayButton}
          approveAll={(reload) => <ApproveAllButton {...tab.engine} noun={tab.noun.toLowerCase()} onDone={reload} />} />
      ) : (
      <RequestQueue key={type} type={type} noun={tab.noun} options={options} tabs={tabs} shared={shared} headerAction={awayButton}
        approveAll={(reload) => <ApproveAllButton {...tab.engine} noun={tab.noun.toLowerCase()} onDone={reload} />} />
      )}
      <DelegationPanel open={away} onClose={() => setAway(false)} />
    </>
  );
}

interface QueueProps {
  type: RequestType;
  noun: string;
  options: FilterOptionsDto | null;
  tabs: React.ReactNode;
  shared: QueueFilters;
  headerAction: React.ReactNode;
  /** The "Approve all" button, given how to reload the list after it. */
  approveAll: (reload: () => void) => React.ReactNode;
}

function RequestQueue({ type, noun, options, tabs, shared, headerAction, approveAll }: QueueProps) {
  const [openId, setOpenId] = React.useState<number | null>(null);
  // Below lg the filters fold away behind a button, so the requests stay on screen.
  const [showFilters, setShowFilters] = React.useState(false);
  const list = useRequestList(type, shared);
  // Bulk approval: organization admin only for now (approves on everyone's behalf, as an admin override).
  const { role } = useAuth();
  const canBulk = role === 'OrgAdmin';
  const [picked, setPicked] = React.useState<Set<number>>(new Set());
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  React.useEffect(() => { setPicked(new Set()); }, [list.rows]);
  const selection = canBulk ? {
    ids: picked,
    toggle: (id: number) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; }),
    toggleAll: (on: boolean) => setPicked(on ? new Set(list.rows.filter(selectable).map((r) => r.approvalId as number)) : new Set()),
  } : null;
  const approvePicked = () => setConfirm({
    title: `Approve ${picked.size} request${picked.size === 1 ? '' : 's'}?`,
    body: <p className="text-sm text-fg-muted">Each is approved as an admin decision, whatever step it is waiting on. The employees are told as usual.</p>,
    cta: 'Approve',
    run: async () => {
      try {
        const res = await bulkDecide([...picked], 'approve');
        if (res.failed) showError(`${res.succeeded} approved, ${res.failed} not: ${res.results.filter((r) => !r.ok).map((r) => r.message).filter(Boolean)[0] || 'try them one by one'}`);
        else showSuccess(`${res.succeeded} approved`);
      } catch (e) {
        showError(messageOf(e));
      }
      list.reload();
    },
  });

  return (
    <div className="flex flex-col gap-3 lg:h-full lg:min-h-0">
      <div className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-3.5 2xl:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg 2xl:text-xl">Approvals</h1>
            <span className="inline-flex items-center rounded-md border border-line bg-bg-subtle px-2 py-0.5 text-xs font-semibold text-fg-muted">{list.total}</span>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {list.access.canTrack && (
              <div className="w-full sm:w-80"><SegmentedControl options={SCOPES} value={list.scope} onChange={list.setScope} /></div>
            )}
            <div className="flex gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">
              {approveAll(list.reload)}
              {headerAction}
            </div>
          </div>
        </div>

        {tabs}

        {/* Where the requests stand under the current filters; a click narrows to that status. */}
        <div className="flex items-center gap-2">
          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto tt-scroll-hidden sm:flex-wrap">
            {COUNTED.map((s) => (
              <button key={s} type="button" onClick={() => list.update('status', s)}
                className={cx('inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold transition-colors', list.filters.status === s ? ROW_STATUS[s].className : 'border-line text-fg-muted hover:bg-bg-subtle')}>
                {ROW_STATUS[s].label}<span className="tabular-nums">{list.counts[s] ?? 0}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => setShowFilters((v) => !v)} aria-expanded={showFilters}
            className={cx('inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold lg:hidden', showFilters || list.filtered ? 'border-fg text-fg' : 'border-line text-fg-muted')}>
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filters{list.filtered ? ' ·' : ''}
          </button>
        </div>

        <RequestFilters collapsed={!showFilters} scope={list.scope} filters={list.filters} update={list.update} searchInput={list.searchInput} onSearch={list.setSearchInput}
          options={options} filtered={list.filtered} onClear={list.clear} />
      </div>

      <div className="relative flex min-h-[24rem] flex-col overflow-hidden rounded-xl border border-line bg-surface shadow-xs lg:min-h-0 lg:flex-1">
        {list.error && <div className="border-b border-line p-3"><Alert message={list.error} /></div>}
        {list.loading ? (
          <div className="space-y-2 p-4" aria-busy="true">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-12" />)}</div>
        ) : list.rows.length === 0 ? (
          <ApprovalsEmptyState noun={noun} filtered={list.filtered} tracking={list.scope === 'all'} onClear={list.clear} />
        ) : (
          <>
            <div className={cx('flex min-h-0 flex-1 flex-col transition-opacity duration-200', list.fetching ? 'opacity-70' : 'opacity-100')}>
              {selection && picked.size > 0 && (
                <div className="flex items-center justify-between gap-3 border-b border-line bg-bg-subtle px-4 py-2">
                  <span className="text-sm font-semibold text-fg">{picked.size} selected</span>
                  <span className="flex gap-2">
                    <button type="button" onClick={() => setPicked(new Set())} className="inline-flex h-8 items-center rounded-lg border border-line bg-surface px-3 text-xs font-semibold text-fg hover:bg-bg-subtle">Clear</button>
                    <button type="button" onClick={approvePicked} className="inline-flex h-8 items-center rounded-lg bg-[var(--tt-primary)] px-3 text-xs font-semibold text-[var(--tt-on-primary)]">Approve selected</button>
                  </span>
                </div>
              )}
              <RequestTable type={type} rows={list.rows} onOpen={(r) => setOpenId(r.approvalId)} selection={selection} />
            </div>
            <div className="border-t border-line bg-surface px-4 py-2.5">
              <Pagination currentPage={list.page} totalPages={list.totalPages} totalItems={list.total} pageSize={list.pageSize} onPageChange={list.setPage} onPageSizeChange={list.setPageSize} />
            </div>
          </>
        )}
      </div>

      <RequestDrawer id={openId} onClose={() => setOpenId(null)} onChanged={list.reload} />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
