'use client';

import React from 'react';
import { ChevronDown, Pencil } from 'lucide-react';
import { cx } from '@/theme/tokens';
import type { PayLine } from '../../types/payrollRuns.model';
import { days, money } from '../../utils/format';
import { SectionCard, actionBtn } from './controls';
import { LinesEditor } from './LinesEditor';
import { AddLineForm } from './AddLineForm';

function Line({ line, onEdit }: { line: PayLine; onEdit?: () => void }) {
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
    const unit = row.extra?.type === 'off_day' ? (row.quantity === 1 ? 'day' : 'days') : 'h';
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

/**
 * `kind`: an Earnings or Deductions card, which can also add a line. `onEditExtra`: earnings fold extra work into one
 * row per kind; this offers changing its hours / days (a draft payroll).
 */
export function LinesTable({ title, lines, total, empty, edit, kind, onEditExtra }: {
  title: string; lines: PayLine[]; total: number; empty: string; edit?: LinesEdit; kind?: 'earning' | 'deduction';
  onEditExtra?: (type: NonNullable<PayLine['extra']>['type']) => void;
}) {
  const [editing, setEditing] = React.useState(false);
  const [adding, setAdding] = React.useState(false);
  const canEdit = Boolean(edit) && lines.length > 0;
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
        <LinesEditor
          lines={lines}
          runId={edit.runId}
          employeeId={edit.employeeId}
          stage={edit.stage}
          onDone={(changed) => {
            setEditing(false);
            if (changed) edit.onSaved();
          }}
        />
      ) : lines.length === 0 ? (
        adding ? null : <p className="px-4 py-5 text-center text-xs text-fg-muted">{empty}</p>
      ) : (
        <ul className="divide-y divide-line/70">
          {(kind === 'earning' ? foldExtraWork(lines) : lines).map((l) => (
            <Line key={l.key} line={l} onEdit={onEditExtra && l.key.startsWith('extra:') && l.extra ? () => onEditExtra(l.extra!.type) : undefined} />
          ))}
        </ul>
      )}
    </SectionCard>
  );
}
