'use client';

import React from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { addMonths, formatDayTime, formatMonth } from '@/lib/datetime';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { inputCls } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { num } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/dpr.api';
import type { DayState, DprAuto, DprLine, DprStatus, DprTarget } from '../../api/dpr.api';
import { STATUS_LABEL } from '../../constants/dpr.constants';
import { mini, miniHead } from '../billing/parts';
import { PctBar } from '../insights/parts';

// Pieces shared by the new daily report screens (BMS phase 9): guard, status pill, day chip, month picker, the sites on
// the daily report, the day's records, targets and work lines. Monochrome only.

/**
 * Daily report pages: the feature, then (for lists) one of `perms`. The report page passes no perms: an approver asked
 * by an Approval Flow opens it from the inbox, and the server decides what they see.
 */
export function DprGuard({ perms, children }: { perms?: string[]; children: React.ReactNode }) {
  const base = useQsBase();
  return (
    <RouteGuard requiredFeature="BMS_FEATURE" requiredPermissions={perms || []} requireAny
      fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      {children}
    </RouteGuard>
  );
}

const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold';

/** Monochrome: approved solid ink, sent outlined, draft grey, old light grey. */
export function DprStatusPill({ status }: { status: DprStatus }) {
  return (
    <span className={cx(pill,
      status === 'approved' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'submitted' && 'border-fg/80 bg-surface text-fg',
      status === 'draft' && 'border-line bg-bg-subtle text-fg',
      status === 'archived' && 'border-line bg-surface text-fg-muted')}>
      {status === 'approved' && <Check className="h-3 w-3" />}
      {status === 'submitted' && <span className="h-1.5 w-1.5 rounded-full bg-fg" />}
      {STATUS_LABEL[status]}
    </span>
  );
}

/** A day's state in the month grid: approved solid ink, sent outlined, draft grey, missing bold red text, old light grey; nothing for days before the start and future days. */
export function DayChip({ state }: { state: DayState }) {
  if (state === 'not_started' || state === 'future') return null;
  if (state === 'missing') return <span className="text-[11px] font-bold text-[var(--tt-danger)]">Missing</span>;
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[10px] font-semibold sm:text-[11px]',
      state === 'approved' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      state === 'submitted' && 'border-fg/80 bg-surface text-fg',
      state === 'draft' && 'border-line bg-bg-subtle text-fg',
      state === 'archived' && 'border-line/70 bg-surface text-fg-subtle')}>
      {state === 'approved' && <Check className="h-3 w-3" />}
      {STATUS_LABEL[state]}
    </span>
  );
}

/** Previous / next month, or pick one. */
export function MonthPicker({ value, onChange, max }: { value: string; onChange: (m: string) => void; max?: string }) {
  const next = addMonths(value, 1);
  const btn = 'flex h-10 w-10 items-center justify-center rounded-lg border border-line bg-surface text-fg hover:bg-bg-subtle disabled:cursor-not-allowed disabled:opacity-40';
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" aria-label="Previous month" onClick={() => onChange(addMonths(value, -1))} className={btn}><ChevronLeft className="h-4 w-4" /></button>
      <label className="relative">
        <span className="sr-only">Month</span>
        <input type="month" value={value} max={max} aria-label="Month" onChange={(e) => e.target.value && onChange(e.target.value)} className={cx(inputCls(), 'w-44')} />
      </label>
      <button type="button" aria-label="Next month" disabled={Boolean(max && next > max)} onClick={() => onChange(next)} className={btn}><ChevronRight className="h-4 w-4" /></button>
      <span className="hidden text-xs font-semibold text-fg-muted sm:inline">{formatMonth(value)}</span>
    </div>
  );
}

export interface DprSiteOption { id: number; name: string; code: string | null; starts_on: string | null; active: boolean }

/** Sites on the daily report (switched on now, or with old reports) with their start date: the settings answer lists only the caller's sites. */
export function useDprSites() {
  const s = useAsync(() => api.settings(), []);
  const sites: DprSiteOption[] = React.useMemo(
    () => (s.data?.sites || []).map((x) => ({ id: x.site_id, name: x.name, code: x.code, starts_on: x.starts_on, active: x.active })),
    [s.data],
  );
  return { sites, settings: s.data || null, loading: s.loading, error: s.error };
}

/** Picks the first site by itself when the address names none (or one not in the list). */
export function useFirstSite(sites: { id: number }[], siteId: number | null, setSite: (id: number) => void) {
  React.useEffect(() => {
    if (!sites.length) return;
    if (!siteId || !sites.some((s) => s.id === siteId)) setSite(sites[0].id);
  }, [sites, siteId]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A number with its unit, or a dash. */
export const qty = (q: number | null | undefined, unit?: string | null) => (q === null || q === undefined ? '—' : `${num(q, 3)}${unit ? ` ${unit}` : ''}`);

/** Work lines (work done or planned) as a small table. */
export function LinesTable({ lines, empty = 'None' }: { lines: DprLine[]; empty?: string }) {
  if (!lines.length) return <p className="text-xs text-fg-muted">{empty}</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] border-collapse">
        <thead><tr><th className={miniHead}>Place</th><th className={miniHead}>Work</th><th className={cx(miniHead, 'text-right')}>Quantity</th><th className={miniHead}>Note</th></tr></thead>
        <tbody>
          {lines.map((l, i) => (
            <tr key={i}>
              <td className={mini}>{l.place || [l.level, l.zone].filter(Boolean).join(' · ') || '—'}</td>
              <td className={cx(mini, 'font-semibold')}>{l.activity || '—'}</td>
              <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{qty(l.quantity, l.unit)}</td>
              <td className={cx(mini, 'text-fg-muted')}>{l.note || ''}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Month targets: target, today, month so far and a bar. */
export function TargetsTable({ targets, showToday = true }: { targets: DprTarget[]; showToday?: boolean }) {
  if (!targets.length) return <p className="text-xs text-fg-muted">No targets for this month.</p>;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] border-collapse">
        <thead>
          <tr>
            <th className={miniHead}>Work</th>
            <th className={cx(miniHead, 'text-right')}>Target</th>
            {showToday && <th className={cx(miniHead, 'text-right')}>Today</th>}
            <th className={cx(miniHead, 'text-right')}>Done</th>
            <th className={cx(miniHead, 'w-40')}>%</th>
          </tr>
        </thead>
        <tbody>
          {targets.map((t, i) => (
            <tr key={`${t.activity_key}-${t.location_id}-${t.level}-${i}`}>
              <td className={mini}>
                <span className="block font-semibold">{t.activity}</span>
                {(t.place || t.level) && <span className="block text-[11px] text-fg-muted">{t.place || t.level}</span>}
              </td>
              <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{qty(t.quantity, t.unit)}</td>
              {showToday && <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{qty(t.today, t.unit)}</td>}
              <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{qty(t.done, t.unit)}</td>
              <td className={mini}><PctCell pct={t.pct} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PctCell({ pct }: { pct: number | null }) {
  return (
    <div className="flex items-center gap-2">
      <div className="min-w-0 flex-1"><PctBar pct={pct} /></div>
      <span className={cx('w-12 text-right text-xs tabular-nums', (pct ?? 0) >= 100 ? 'font-bold text-fg' : 'text-fg-muted')}>{pct === null ? '—' : `${num(pct, 1)}%`}</span>
    </div>
  );
}

function Tile({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line p-2.5">
      <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-fg-muted">{label}</p>
      <p className="mt-1 text-base font-extrabold leading-none tabular-nums text-fg">{value}</p>
    </div>
  );
}

/** "From the day's records": pours, inspections, records, materials, permits, toolbox talks, labour and staff. */
export function AutoBlock({ auto }: { auto: DprAuto | null }) {
  if (!auto) return <p className="text-xs text-fg-muted">Nothing recorded.</p>;
  const pours = auto.pours || [];
  if (auto.legacy) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Tile label="Pours" value={pours.length} />
        <Tile label="Concrete m³" value={num(auto.concrete_m3 ?? pours.reduce((s, p) => s + (p.m3 || 0), 0), 2)} />
      </div>
    );
  }
  const m3 = pours.reduce((s, p) => s + (Number(p.m3) || 0), 0);
  const ins = auto.inspections;
  const recs = Object.entries(auto.records || {}).filter(([, v]) => v) as [string, { raised: number; closed: number }][];
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <Tile label="Pours" value={pours.length} />
        <Tile label="Concrete m³" value={num(m3, 2)} />
        <Tile label="Inspections" value={ins ? `${ins.raised} / ${ins.approved} / ${ins.sent_back}` : '—'} />
        <Tile label="Labour" value={auto.labour ? auto.labour.total : '—'} />
        <Tile label="Staff present" value={auto.staff_present ?? '—'} />
        <Tile label="Toolbox talks" value={auto.toolbox ? `${auto.toolbox.talks} · ${auto.toolbox.people} people` : '—'} />
      </div>
      {ins && <p className="text-[11px] text-fg-muted">Inspections: raised / approved / sent back.</p>}

      {pours.length > 0 && (
        <MiniTable head={['Pour', 'Place', 'Grade', 'm³', 'Status']} rows={pours.map((p) => [
          p.number || '—', [p.level, p.zone].filter(Boolean).join(' · ') || '—', p.grade || '—', `${num(p.m3, 2)}${p.planned_m3 ? ` of ${num(p.planned_m3, 2)}` : ''}`, p.status || '—',
        ])} />
      )}
      {recs.length > 0 && (
        <MiniTable head={['Records', 'Raised', 'Closed']} rows={recs.map(([k, v]) => [k === 'ncr' ? 'NCR' : k === 'safety' ? 'Safety observations' : k.replace(/_/g, ' '), v.raised, v.closed])} />
      )}
      {(auto.materials || []).length > 0 && (
        <MiniTable head={['Material', 'In / out', 'Quantity']} rows={(auto.materials || []).map((m) => [m.name, m.kind === 'inward' ? 'Received' : 'Issued', qty(m.quantity, m.unit)])} />
      )}
      {(auto.permits || []).length > 0 && (
        <MiniTable head={['Permit', 'Type', 'Status', 'Time']} rows={(auto.permits || []).map((p) => [p.number, p.type, p.status, `${p.valid_from ? formatDayTime(p.valid_from) : '—'} to ${p.valid_to ? formatDayTime(p.valid_to) : '—'}`])} />
      )}
      {(auto.labour?.by_contractor || []).length > 0 && (
        <MiniTable head={['Contractor', 'Labour']} rows={(auto.labour?.by_contractor || []).map((c) => [c.name, c.count])} />
      )}
    </div>
  );
}

export function MiniTable({ head, rows }: { head: string[]; rows: React.ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead><tr>{head.map((h) => <th key={h} className={miniHead}>{h}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={cx(mini, j === 0 && 'font-semibold')}>{c}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

/** A pick list as a select: a first "pick" line, then the options. Red border with the error under it is the caller's Field. */
export function Select<T extends string | number>({ value, options, onChange, placeholder = 'Pick', label, error, disabled, allowEmpty }: {
  value: T | null | undefined; options: { value: T; label: string }[]; onChange: (v: T | null) => void; placeholder?: string; label: string; error?: string; disabled?: boolean;
  /** The first line can be picked to clear. */
  allowEmpty?: boolean;
}) {
  const i = options.findIndex((o) => o.value === value);
  return (
    <select aria-label={label} aria-invalid={Boolean(error)} disabled={disabled} value={i >= 0 ? String(i) : ''}
      onChange={(e) => onChange(e.target.value === '' ? null : options[Number(e.target.value)].value)} className={inputCls(error)}>
      <option value="" disabled={!allowEmpty}>{placeholder}</option>
      {options.map((o, j) => <option key={`${String(o.value)}-${j}`} value={j}>{o.label}</option>)}
    </select>
  );
}
