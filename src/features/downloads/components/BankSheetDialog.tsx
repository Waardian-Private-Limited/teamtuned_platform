'use client';

import React from 'react';
import { Search } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { messageOf } from '@/lib/api/errors';
import { money } from '@/features/salary-slips/utils/format';
import { cx } from '@/theme/tokens';
import type { BankChoice, BankMode, BankOptionDto } from '../types/downloads.dto';

const MODES = [
  { value: 'all', label: 'All banks' },
  { value: 'only', label: 'Only selected' },
  { value: 'except', label: 'All except selected' },
] as const;

// The last choice, so a monthly "HDFC only" export is one click next time.
const MEMORY = 'tt.bankSheetChoice';

function remembered(): BankChoice | null {
  try {
    const v = JSON.parse(localStorage.getItem(MEMORY) || 'null');
    return v && MODES.some((m) => m.value === v.mode) && Array.isArray(v.keys) ? v : null;
  } catch {
    return null;
  }
}

interface Props {
  open: boolean;
  /** What the sheet is for, e.g. "Acme · Nov 2026". */
  subtitle?: string;
  onClose: () => void;
  /** The banks in the sheet. */
  load: () => Promise<BankOptionDto[]>;
  /** Starts the export; returns an error message to show, or null when it started. */
  onExport: (choice: BankChoice) => Promise<string | null>;
}

/** Picks which banks a bank sheet holds: all of them, only the ticked ones, or all except the ticked ones. */
export function BankSheetDialog({ open, subtitle, onClose, load, onExport }: Props) {
  const [banks, setBanks] = React.useState<BankOptionDto[] | null>(null);
  const [mode, setMode] = React.useState<BankMode>('all');
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const [query, setQuery] = React.useState('');
  const [error, setError] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const loadRef = React.useRef(load);
  loadRef.current = load;

  React.useEffect(() => {
    if (!open) return;
    let live = true;
    setBanks(null);
    setError('');
    setQuery('');
    loadRef.current()
      .then((list) => {
        if (!live) return;
        setBanks(list);
        const last = remembered();
        const keys = (last?.keys || []).filter((k) => list.some((b) => b.key === k));
        setMode(last && keys.length ? last.mode : 'all');
        setPicked(new Set(keys));
      })
      .catch((err) => live && (setBanks([]), setError(messageOf(err))));
    return () => {
      live = false;
    };
  }, [open]);

  const choosing = mode !== 'all';
  const kept = (banks || []).filter((b) => mode === 'all' || (mode === 'only' ? picked.has(b.key) : !picked.has(b.key)));
  const people = kept.reduce((s, b) => s + b.employees, 0);
  const amount = kept.reduce((s, b) => s + b.amount, 0);
  const shown = (banks || []).filter((b) => !query || `${b.name} ${b.code || ''}`.toLowerCase().includes(query.toLowerCase()));

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const submit = async () => {
    if (choosing && !picked.size) return setError('Tick at least one bank');
    if (!people) return setError('No one is left in the sheet with this choice');
    const choice: BankChoice = { mode, keys: choosing ? [...picked] : [] };
    setBusy(true);
    setError('');
    try {
      const err = await onExport(choice);
      if (err) return setError(err);
      try {
        localStorage.setItem(MEMORY, JSON.stringify(choice));
      } catch {
        // Private mode: nothing to remember.
      }
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Bank sheet"
      maxWidthClassName="max-w-lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={submit} loading={busy} disabled={!banks || !banks.length}>
            Export
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        {subtitle && <p className="text-sm text-fg-muted">{subtitle}</p>}
        <SegmentedControl
          options={MODES}
          value={mode}
          onChange={(v) => {
            setMode(v);
            setError('');
          }}
          disabled={busy}
        />
        <p className="text-[11px] text-fg-muted">
          {choosing
            ? mode === 'only'
              ? 'Tick the banks to keep in the sheet.'
              : 'Tick the banks to leave out of the sheet.'
            : 'Every bank is in the sheet.'}{' '}
          Banks are matched by the IFSC code, so &quot;HDFC&quot; and &quot;HDFC Bank Ltd&quot; are one bank.
        </p>

        {banks && banks.length > 8 && (
          <label className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-1.5">
            <Search className="h-3.5 w-3.5 text-fg-muted" />
            <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search bank or IFSC code" className="w-full bg-transparent text-sm outline-none" />
          </label>
        )}

        <div className="max-h-72 overflow-y-auto rounded-xl border border-line">
          {!banks && <p className="px-3 py-6 text-center text-sm text-fg-muted">Loading banks…</p>}
          {banks && !banks.length && !error && <p className="px-3 py-6 text-center text-sm text-fg-muted">No one in this sheet is paid by bank.</p>}
          {shown.map((b) => {
            const on = picked.has(b.key);
            const out = mode === 'only' ? !on : mode === 'except' && on;
            return (
              <label
                key={b.key}
                className={cx(
                  'flex items-center gap-3 border-b border-line px-3 py-2 last:border-b-0',
                  choosing ? 'cursor-pointer hover:bg-bg-subtle' : 'cursor-default',
                  out && 'opacity-50'
                )}
              >
                <input
                  type="checkbox"
                  className="h-4 w-4 cursor-pointer rounded border-line-strong accent-[var(--tt-primary)] disabled:cursor-default"
                  checked={choosing && on}
                  disabled={!choosing || busy}
                  onChange={() => toggle(b.key)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-fg">
                    {b.name}
                    {b.code && <span className="ml-1.5 rounded border border-line px-1 text-[10px] font-medium text-fg-muted">{b.code}</span>}
                  </span>
                  <span className="block text-[11px] text-fg-muted">
                    {b.employees} {b.employees === 1 ? 'employee' : 'employees'}
                  </span>
                </span>
                <span className="text-sm tabular-nums text-fg">{money(b.amount)}</span>
              </label>
            );
          })}
        </div>

        {banks && banks.length > 0 && (
          <p className="text-xs text-fg">
            In the sheet: <span className="font-semibold">{people}</span> {people === 1 ? 'employee' : 'employees'} · <span className="font-semibold tabular-nums">{money(amount)}</span>
          </p>
        )}
        {error && <p className="text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
      </div>
    </Dialog>
  );
}
