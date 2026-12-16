'use client';

import React from 'react';
import { Check, ChevronDown, ChevronUp } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Switch } from '@/components/ui/Switch';
import { inputCls } from '@/features/quality-safety/components/parts';
import type { InspectionResult, InspectionStatus } from '../api/inspections.api';
import { RESULT_LABEL, STATUS_LABEL } from '../constants/inspections.constants';

// Small pieces shared by the BMS inspection screens: big tap chips, a pick list that turns into a select when long,
// a switch row, a "More" fold and the status pill.

const chip = (on: boolean, error?: string) => cx('inline-flex min-h-10 items-center gap-1.5 rounded-full border px-3.5 text-xs font-semibold transition-colors sm:text-[13px] disabled:cursor-not-allowed disabled:opacity-50',
  on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : error ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle');

/** Pick one or more. */
export function Chips<T extends string | number>({ options, value, onChange, label, error, disabled }: {
  options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; label: string; error?: string; disabled?: boolean;
}) {
  return (
    <div role="group" aria-label={label} aria-invalid={Boolean(error)} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={String(o.value)} type="button" aria-pressed={on} disabled={disabled} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])} className={chip(on, error)}>
            {on && <Check className="h-3.5 w-3.5" />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Pick one: chips while the list is short, a select when it is long. */
export function PickOne<T extends string | number>({ options, value, onChange, label, error, placeholder = 'Pick one', many = 14, disabled }: {
  options: { value: T; label: string; hint?: string }[]; value: T | null; onChange: (v: T) => void; label: string; error?: string; placeholder?: string; many?: number; disabled?: boolean;
}) {
  if (options.length > many) {
    const i = options.findIndex((o) => o.value === value);
    return (
      <select aria-label={label} aria-invalid={Boolean(error)} disabled={disabled} value={i >= 0 ? String(i) : ''} onChange={(e) => e.target.value !== '' && onChange(options[Number(e.target.value)].value)} className={inputCls(error)}>
        <option value="">{placeholder}</option>
        {options.map((o, j) => <option key={String(o.value)} value={j}>{o.label}</option>)}
      </select>
    );
  }
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={Boolean(error)} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button key={String(o.value)} type="button" role="radio" aria-checked={value === o.value} disabled={disabled} title={o.hint} onClick={() => onChange(o.value)} className={chip(value === o.value, error)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A switch with its name and what it changes. */
export function SwitchRow({ label, hint, checked, onChange, disabled }: { label: string; hint?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-line p-3">
      <div className="min-w-0">
        <p className="text-xs font-semibold text-fg sm:text-[13px]">{label}</p>
        {hint && <p className="text-[11px] text-fg-muted">{hint}</p>}
      </div>
      <Switch checked={checked} onChange={onChange} label={label} disabled={disabled} />
    </div>
  );
}

/** Optional things, folded until asked for (open by itself when something inside has an error). */
export function More({ children, label = 'More', open: forced }: { children: React.ReactNode; label?: string; open?: boolean }) {
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => { if (forced) setOpen(true); }, [forced]);
  return (
    <div>
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex min-h-9 items-center gap-1 text-xs font-semibold text-fg underline-offset-2 hover:underline">
        {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}{label}
      </button>
      {open && <div className="mt-3 space-y-4">{children}</div>}
    </div>
  );
}

/** Monochrome: open is an outline, waiting is grey, approved is solid ink, rejected is red, cancelled is struck through. */
export function InspectionStatusPill({ status }: { status: InspectionStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'open' && 'border-fg/70 bg-surface text-fg',
      status === 'submitted' && 'border-line bg-bg-subtle text-fg',
      status === 'signoff' && 'border-dashed border-fg/60 bg-bg-subtle text-fg',
      status === 'approved' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'rejected' && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
      status === 'cancelled' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {(status === 'submitted' || status === 'signoff') && <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />}
      {status === 'approved' && <Check className="h-3 w-3" />}
      {STATUS_LABEL[status]}
    </span>
  );
}

export function ResultText({ result }: { result: InspectionResult | null }) {
  if (!result) return null;
  return <span className={cx('text-[11px] font-semibold', result === 'rejected' ? 'text-[var(--tt-danger)]' : 'text-fg-muted')}>{RESULT_LABEL[result]}</span>;
}

// ---------- dates

const pad = (n: number) => String(n).padStart(2, '0');
/** An ISO time as the value of a datetime-local input, in the browser's time. */
export function toLocalInput(iso: string | Date | null | undefined): string {
  if (!iso) return '';
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
/** A datetime-local value as ISO (UTC), or null when empty. */
export function fromLocalInput(v: string): string | null {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Errors no field on screen shows, as one line (so nothing the server says is lost). */
export function otherErrors(errors: Record<string, string>, shown: (key: string) => boolean): string {
  return Object.entries(errors).filter(([k]) => !shown(k)).map(([, v]) => v).filter(Boolean).join('. ');
}

/** Removes error keys (exact, or starting with `prefix.`). */
export function dropErrors(errors: Record<string, string>, ...keys: string[]): Record<string, string> {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => !keys.some((x) => k === x || k.startsWith(`${x}.`))));
}
