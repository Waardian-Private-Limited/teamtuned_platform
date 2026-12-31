'use client';

import React from 'react';
import { Download, FileSpreadsheet, FileText, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { addDays, monthRange, orgToday, useOrgTimezone } from '@/lib/datetime';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField } from '@/components/ui/FormControls';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { KIND, PARTS, PRIORITIES, PRIORITY_LABEL, SOURCE_LABEL, SOURCES, STATUS_FILTERS, VIEW_LABEL, VIEWS } from '../constants/qs.constants';
import type { QsKind, QsPart, QsPriority, QsSites, QsSource, QsStatus, QsView } from '../types/qs.types';
import { siteFilterOptions } from '../utils/qs.utils';

type Format = 'xlsx' | 'pdf';
type StatusPick = QsStatus | 'active' | 'blocked' | 'overdue';

/** Filters of the page the popup has no field for (tower, agency, type, search): kept, each removable. */
export interface ExportExtra {
  key: 'party_id' | 'location_id' | 'category' | 'subcategory' | 'q';
  value: string | number;
  label: string;
}

/** Where the popup starts: the filters of the page it opens from. */
export interface ExportStart {
  view?: QsView;
  site_id?: number | null;
  status?: QsStatus | 'active' | 'blocked' | null;
  overdue?: boolean;
  source?: QsSource | null;
  priority?: QsPriority | null;
  from?: string;
  to?: string;
  extras?: ExportExtra[];
}

const FORMATS: { value: Format; label: string; hint: string; icon: typeof FileText }[] = [
  { value: 'xlsx', label: 'Excel', hint: 'One row per record, easy to filter', icon: FileSpreadsheet },
  { value: 'pdf', label: 'PDF', hint: 'Ready to print or share', icon: FileText },
];
/** The server leaves photos out of a file with more records than this. */
const MAX_PHOTO_RECORDS = 500;
const STATUSES: { value: StatusPick; label: string }[] = [...STATUS_FILTERS, { value: 'overdue', label: 'Overdue' }];
const dateInput = 'h-9 w-full min-w-0 rounded-lg border bg-surface px-3 text-sm text-fg outline-none focus:border-[var(--tt-primary)]';
const heading = 'mb-2 text-xs font-bold uppercase tracking-wide text-fg-muted';

function presets(today: string) {
  const month = monthRange(today.slice(0, 7));
  const last = monthRange(addDays(month.from, -1).slice(0, 7));
  return [
    { label: 'All dates', from: '', to: '' },
    { label: 'Today', from: today, to: today },
    { label: 'Last 7 days', from: addDays(today, -6), to: today },
    { label: 'This month', from: month.from, to: today },
    { label: 'Last month', from: last.from, to: last.to },
    { label: 'Last 90 days', from: addDays(today, -89), to: today },
  ];
}

/**
 * The register as Excel or PDF, with its own filters: one kind's list (`kind`), or a part's dashboard where the type is
 * picked here. Starts from the page's filters; changing them does not touch the page. Mount it while open.
 */
export function QsExportDialog({ part, kind, start, sites, labels, onClose }: {
  part: QsPart;
  /** Fixed on a register page; on the dashboard, the type picked there (null = all) and `null` allowed here. */
  kind: { fixed: QsKind } | { picked: QsKind | null };
  start: ExportStart;
  sites: QsSites | null;
  /** The form's own names; null hides the field (the kind's form does not use it). Left out: shown with the usual name. */
  labels?: { source?: string | null; priority?: string | null };
  onClose: () => void;
}) {
  const { track } = useDownloadCenter();
  const today = orgToday(useOrgTimezone());
  const quick = React.useMemo(() => presets(today), [today]);
  const fixed = 'fixed' in kind ? kind.fixed : null;
  const [picked, setPicked] = React.useState<QsKind | null>('picked' in kind ? kind.picked : null);
  const [view, setView] = React.useState<QsView>(start.view ?? 'all');
  const [siteId, setSiteId] = React.useState<number | null>(start.site_id ?? null);
  const [status, setStatus] = React.useState<StatusPick | null>(start.status ?? (start.overdue ? 'overdue' : null));
  // A page can ask for a status and overdue together; picking a status here replaces both.
  const [alsoOverdue, setAlsoOverdue] = React.useState(Boolean(start.status && start.overdue));
  const [source, setSource] = React.useState<QsSource | null>(start.source ?? null);
  const [priority, setPriority] = React.useState<QsPriority | null>(start.priority ?? null);
  const [from, setFrom] = React.useState(start.from ?? '');
  const [to, setTo] = React.useState(start.to ?? '');
  const [extras, setExtras] = React.useState<ExportExtra[]>(start.extras ?? []);
  const [format, setFormat] = React.useState<Format>('xlsx');
  const [photos, setPhotos] = React.useState(true);
  const [busy, setBusy] = React.useState(false);
  const [failed, setFailed] = React.useState('');

  const query = {
    kind: fixed ?? picked, domain: part, view, site_id: siteId, status: status === 'overdue' ? undefined : status ?? undefined, overdue: status === 'overdue' || alsoOverdue,
    source, priority, from: from || undefined, to: to || undefined, ...Object.fromEntries(extras.map((x) => [x.key, x.value])),
  };
  const rangeError = from && to && from > to ? 'The first date cannot be after the last' : '';
  const key = JSON.stringify(query);
  const found = useAsync(() => api.countRegister(query), [key], !rangeError);
  const total = found.loading || found.error ? null : found.data?.total ?? null;

  const run = async () => {
    setBusy(true);
    setFailed('');
    try {
      track(await api.exportRegister({ ...query, format, photos }));
      showSuccess('The register is being prepared. Find it in Downloads.');
      onClose();
    } catch (e) { setFailed(messageOf(e)); } finally { setBusy(false); }
  };

  const siteOptions = siteFilterOptions(sites);
  // Towers and agencies belong to a site: another site drops them.
  const changeSite = (v: number | null) => { setSiteId(v); setExtras((l) => l.filter((x) => x.key !== 'location_id' && x.key !== 'party_id')); };
  const what = fixed ? KIND[fixed].title : PARTS[part].title;

  return (
    <Dialog open onClose={onClose} maxWidthClassName="max-w-xl"
      title={<div><h2 className="text-base font-bold text-fg">Export {what}</h2><p className="text-xs text-fg-muted">Prepared in the background. It appears in Downloads when it is ready.</p></div>}
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          <p aria-live="polite" className="mr-auto text-xs font-semibold text-fg">
            {rangeError ? '' : found.loading ? 'Counting…' : total === null ? '' : total === 0 ? 'No records match' : `${total} record${total === 1 ? '' : 's'}`}
          </p>
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn icon={Download} loading={busy} disabled={Boolean(rangeError) || total === 0} onClick={run}>Export</Btn>
        </div>
      )}>
      <div className="space-y-5">
        <section>
          <h3 className={heading}>Dates raised</h3>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {quick.map((p) => {
              const on = from === p.from && to === p.to;
              return (
                <button key={p.label} type="button" aria-pressed={on} onClick={() => { setFrom(p.from); setTo(p.to); }}
                  className={cx('h-8 rounded-lg border px-3 text-xs font-bold transition-colors', on ? 'border-fg bg-bg-subtle text-fg' : 'border-line text-fg-muted hover:bg-bg-subtle hover:text-fg')}>{p.label}</button>
              );
            })}
          </div>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-fg-muted">From</span>
              <input type="date" value={from} max={today} aria-invalid={Boolean(rangeError)} onChange={(e) => setFrom(e.target.value)} className={cx(dateInput, rangeError ? 'border-[var(--tt-danger)]' : 'border-line')} /></label>
            <label className="flex flex-col gap-1"><span className="text-xs font-medium text-fg-muted">To</span>
              <input type="date" value={to} max={today} onChange={(e) => setTo(e.target.value)} className={cx(dateInput, 'border-line')} /></label>
          </div>
          {rangeError && <p className="mt-1.5 text-xs text-[var(--tt-danger)]">{rangeError}</p>}
        </section>

        <section>
          <h3 className={heading}>Records</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {!fixed && PARTS[part].kinds.length > 1 && (
              <SelectField<QsKind> label="Type" value={picked} onChange={setPicked} placeholder="All types" options={PARTS[part].kinds.map((x) => ({ value: x, label: KIND[x].title }))} />
            )}
            {siteOptions.length > 1 && <SelectField<number> label="Site" numeric value={siteId} onChange={changeSite} placeholder="All sites" options={siteOptions} />}
            <SelectField<StatusPick> label="Status" value={status} onChange={(v) => { setStatus(v); setAlsoOverdue(false); }} placeholder="Any status" options={STATUSES} />
            {labels?.priority !== null && <SelectField<QsPriority> label={labels?.priority || 'Priority'} value={priority} onChange={setPriority} placeholder="Any" options={PRIORITIES.map((x) => ({ value: x, label: PRIORITY_LABEL[x] }))} />}
            {labels?.source !== null && <SelectField<QsSource> label={labels?.source || 'Raised by'} value={source} onChange={setSource} placeholder="Anyone" options={SOURCES.map((x) => ({ value: x, label: SOURCE_LABEL[x] }))} />}
            <SelectField<QsView> label="Show" value={view === 'all' ? null : view} onChange={(v) => setView(v ?? 'all')} placeholder="All records you can see"
              options={VIEWS.filter((v) => v !== 'all').map((v) => ({ value: v, label: VIEW_LABEL[v] }))} />
          </div>
          {(extras.length > 0 || alsoOverdue) && (
            <ul className="mt-3 flex flex-wrap items-center gap-1.5" aria-label="Also from the page">
              {[...(alsoOverdue ? [{ key: 'overdue', label: 'Overdue only', drop: () => setAlsoOverdue(false) }] : []),
                // A sub-type means nothing without its type.
                ...extras.map((x) => ({ key: x.key as string, label: x.label, drop: () => setExtras((l) => l.filter((y) => y.key !== x.key && !(x.key === 'category' && y.key === 'subcategory'))) }))].map((x) => (
                <li key={x.key} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-bg-subtle py-0.5 pl-2.5 pr-1 text-xs font-semibold text-fg">
                  <span className="truncate">{x.label}</span>
                  <button type="button" aria-label={`Remove ${x.label}`} onClick={x.drop} className="rounded-full p-0.5 text-fg-muted hover:bg-line hover:text-fg"><X className="h-3 w-3" /></button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section>
          <h3 className={heading}>File</h3>
          <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="File format">
            {FORMATS.map(({ value, label, hint, icon: Icon }) => (
              <button key={value} type="button" role="radio" aria-checked={format === value} onClick={() => setFormat(value)}
                className={cx('flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition-colors', format === value ? 'border-fg bg-bg-subtle ring-1 ring-fg' : 'border-line bg-surface hover:bg-bg-subtle')}>
                <Icon className="h-5 w-5 text-fg" />
                <span className="text-sm font-bold text-fg">{label}</span>
                <span className="text-[11px] leading-snug text-fg-muted">{hint}</span>
              </button>
            ))}
          </div>
          <label className="mt-3 flex cursor-pointer items-center gap-2 text-sm font-semibold text-fg">
            <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} className="h-4 w-4 accent-[var(--tt-primary)]" />
            Before and after photos
          </label>
          {photos && total !== null && total > MAX_PHOTO_RECORDS && <p className="mt-1 text-xs text-fg-muted">More than {MAX_PHOTO_RECORDS} records: this file will have no photos. Pick fewer records to get them.</p>}
        </section>
        {(failed || found.error) && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{failed || found.error}</p>}
      </div>
    </Dialog>
  );
}
