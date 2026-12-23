'use client';

import React from 'react';
import { ChevronDown, Pencil, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import type { PayLine } from '../../types/payrollRuns.model';
import { days, money } from '../../utils/format';
import { SectionCard, actionBtn } from './controls';
import { LinesEditor } from './LinesEditor';
import { AddLineForm } from './AddLineForm';

const removeIcon = 'inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[var(--tt-danger)]/40 text-[var(--tt-danger)] transition-colors hover:bg-[var(--tt-danger)]/10';

function Line({ line, onEdit, onRemove }: { line: PayLine; onEdit?: () => void; onRemove?: () => void }) {
  const [open, setOpen] = React.useState(false);
  const expandable = line.steps.length > 0;
  return (
    <li>
      <div className="flex items-center">
      <button
        type="button"
        disabled={!expandable}
        aria-expanded={expandable ? open : undefined}
        onClick={() => setOpen((v) => !v)}
        className={cx('flex w-full items-center gap-2 px-4 py-2.5 text-left', expandable ? 'transition-colors hover:bg-bg-subtle/60' : 'cursor-default')}
      >
        <span className="flex min-w-0 flex-1 items-center gap-1.5">
          <span className="truncate text-sm text-fg">{line.label}</span>
          {line.badge && (
            <span className="shrink-0 rounded border border-line px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-fg-muted">{line.badge}</span>
          )}
        </span>
        <span className="shrink-0 text-sm font-semibold tabular-nums text-fg">{money(line.amount, true)}</span>
        <ChevronDown aria-hidden className={cx('h-3.5 w-3.5 shrink-0 text-fg-subtle transition-transform duration-150', open && 'rotate-180', !expandable && 'invisible')} />
      </button>
      {onEdit && (
        <button type="button" onClick={onEdit} aria-label={`Change ${line.label}`} title="Change hours / days"
          className="mr-3 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-line text-fg-muted transition-colors hover:bg-bg-subtle hover:text-fg">
          <Pencil aria-hidden className="h-3.5 w-3.5" />
        </button>
      )}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Remove ${line.label}`} title="Remove all hours / days and their pay" className={cx(removeIcon, 'mr-3')}>
          <Trash2 aria-hidden className="h-3.5 w-3.5" />
        </button>
      )}
      </div>
      {expandable && open && (
        <div className="tt-fade-in mx-4 mb-2.5 rounded-lg border border-line bg-bg-subtle/60 px-3 py-2">
          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-fg-subtle">{line.key.startsWith('extra:') ? 'Day by day' : 'How it was calculated'}</p>
          <dl className="space-y-0.5">
            {line.steps.map((s, i) => (
              <div key={`${s.step}-${i}`} className="flex justify-between gap-4 text-xs">
                <dt className="text-fg-muted">{s.step}</dt>
                <dd className="font-semibold tabular-nums text-fg">{s.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </li>
  );
}

const EXTRA_LABEL: Record<NonNullable<PayLine['extra']>['type'], string> = {
  overtime: 'Overtime pay',
  night_ot: 'Night overtime pay',
  off_day: 'Holiday & week-off work pay',
  extra_shift: 'Extra shift pay',
};

/**
 * Extra work paid a line a day folded into one row per kind, "Overtime pay (75.5 h)", where its first day was, as the
 * payslip prints it. Opening the row lists each day and its amount. Editing still works on the day lines.
 */
function foldExtraWork(lines: PayLine[]): PayLine[] {
  const rows = new Map<string, PayLine & { quantity: number; parts: PayLine[] }>();
  const out: PayLine[] = [];
  for (const l of lines) {
    if (!l.extra) { out.push(l); continue; }
    let row = rows.get(l.extra.type);
    if (!row) {
      row = { ...l, key: `extra:${l.extra.type}`, label: EXTRA_LABEL[l.extra.type], amount: 0, fullAmount: null, badge: null, steps: [], edited: false, added: false, quantity: 0, parts: [] };
      rows.set(l.extra.type, row);
      out.push(row);
    }
    row.amount = Math.round((row.amount + l.amount) * 100) / 100;
    row.quantity = Math.round((row.quantity + (l.extra.quantity || 0)) * 100) / 100;
    row.parts.push(l);
    if (l.edited) row.badge = 'Edited';
  }
  for (const row of rows.values()) {
    row.extra = { type: row.extra!.type, quantity: row.quantity };
    const unit = row.extra?.type === 'off_day' ? (row.quantity === 1 ? 'day' : 'days') : row.extra?.type === 'extra_shift' ? (row.quantity === 1 ? 'shift' : 'shifts') : 'h';
    if (row.quantity > 0) row.label = `${row.label} (${days(row.quantity)} ${unit})`;
    row.steps = row.parts.map((p) => ({ step: p.label, value: money(p.amount, true) }));
  }
  return out;
}

export interface LinesEdit {
  runId: number;
  employeeId: number;
  stage: string;
  /** The payroll's company, for a new type made from here. */
  subOrganizationId: number | null;
  /** Keys of every line on the payslip (earnings and deductions), so a type already on it is not added twice. */
  keys: Set<string>;
  onSaved: () => void;
}

/** Extra work paid by the hour or day (not an adjustment of an earlier payment): changed by hours / days, never by hand. */
const isExtraWork = (l: PayLine) => Boolean(l.extra) && l.extra!.quantity !== null;

/**
 * `kind`: an Earnings or Deductions card, which can also add a line. `onEditExtra` / `onRemoveExtra`: earnings fold extra
 * work into one row per kind; these change its hours / days or remove it all (a draft payroll), re-priced by the policy.
 * In edit mode those rows stay as they are, with the same two actions: editing their amount by hand would leave the
 * hours and the calculation behind.
 */
export function LinesTable({ title, lines, total, empty, edit, kind, onEditExtra, onRemoveExtra }: {
  title: string; lines: PayLine[]; total: number; empty: string; edit?: LinesEdit; kind?: 'earning' | 'deduction';
  onEditExtra?: (type: NonNullable<PayLine['extra']>['type']) => void;
  onRemoveExtra?: (type: NonNullable<PayLine['extra']>['type']) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const folded = kind === 'earning' ? foldExtraWork(lines) : lines;
  // Draft payroll: extra work is changed by hours / days only. A finalized one has no re-pricing, so its lines stay hand-editable.
  const byHours = kind === 'earning' && Boolean(onEditExtra);
  const extraRows = byHours ? folded.filter((l) => l.key.startsWith('extra:') && l.extra) : [];
  // An extra-work line already edited by hand stays listed, so "Reset to calculated" can undo it.
  const handLines = byHours ? lines.filter((l) => !isExtraWork(l) || l.edited) : lines;
  const row = (l: PayLine) => {
    const extra = l.key.startsWith('extra:') && l.extra ? l.extra.type : null;
    return <Line key={l.key} line={l} onEdit={onEditExtra && extra ? () => onEditExtra(extra) : undefined} onRemove={onRemoveExtra && extra ? () => onRemoveExtra(extra) : undefined} />;
  };
  const canEdit = Boolean(edit) && handLines.length > 0;
  const canAdd = Boolean(edit) && Boolean(kind);
  return (
    <SectionCard
      title={title}
      aside={
        <span className="flex items-center gap-3">
          {canAdd && !editing && !adding && (
            <button type="button" className={`${actionBtn.secondary} !h-7 !px-2.5 !text-xs`} onClick={() => setAdding(true)}>+ Add</button>
          )}
          {canEdit && !editing && !adding && (
            <button type="button" className={`${actionBtn.secondary} !h-7 !px-2.5 !text-xs`} onClick={() => setEditing(true)}>Edit</button>
          )}
          <span className="text-sm font-bold tabular-nums text-fg">{money(total, true)}</span>
        </span>
      }
    >
      {adding && edit && kind && (
        <AddLineForm
          kind={kind}
          runId={edit.runId}
          employeeId={edit.employeeId}
          subOrganizationId={edit.subOrganizationId}
          stage={edit.stage}
          present={edit.keys}
          onDone={(changed) => {
            setAdding(false);
            if (changed) edit.onSaved();
          }}
        />
      )}
      {editing && edit ? (
        <>
        {extraRows.length > 0 && <ul className="divide-y divide-line/70 border-b border-line/70">{extraRows.map(row)}</ul>}
        <LinesEditor
          lines={handLines}
          runId={edit.runId}
          employeeId={edit.employeeId}
          stage={edit.stage}
          onDone={(changed) => {
            setEditing(false);
            if (changed) edit.onSaved();
          }}
        />
        </>
      ) : lines.length === 0 ? (
        adding ? null : <p className="px-4 py-5 text-center text-xs text-fg-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {folded.map(row)}
        </ul>
      )}
    </SectionCard>
  );
}
