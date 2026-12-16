'use client';

import React from 'react';
import { Check, PauseCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Dialog } from '@/components/ui/Dialog';
import { Drawer } from '@/components/ui/Drawer';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, SectionTitle } from '@/features/quality-safety/components/parts';
import * as api from '../../api/concrete.api';
import type { PourDetail, PourStatus } from '../../api/concrete.api';
import { POUR_STATUS_LABEL } from '../../constants/concrete.constants';
import { otherErrors } from '../ui';

// Pieces shared by the pour screens: the status pill, the box tile, the section box, and a runner for drawers and dialogs.

/** Monochrome: pouring is an outline with a dot, done is solid ink, on hold is red, cancelled is struck through. */
export function PourStatusPill({ status }: { status: PourStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'pouring' && 'border-fg/70 bg-surface text-fg',
      status === 'done' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'on_hold' && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
      status === 'cancelled' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {status === 'pouring' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-fg" />}
      {status === 'done' && <Check className="h-3 w-3" />}
      {status === 'on_hold' && <PauseCircle className="h-3 w-3" />}
      {POUR_STATUS_LABEL[status]}
    </span>
  );
}

export function BoxTile({ label, count, active, onClick }: { label: string; count: number | null; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cx('flex min-h-[4.25rem] min-w-[8rem] flex-1 flex-col justify-between rounded-xl border p-3 text-left transition-colors',
        active ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line bg-surface text-fg hover:bg-bg-subtle')}>
      <span className={cx('text-[11px] font-semibold', active ? 'opacity-80' : 'text-fg-muted')}>{label}</span>
      {count !== null && <span className="text-xl font-extrabold leading-none tabular-nums">{count}</span>}
    </button>
  );
}

export function Box({ title, right, children, className }: { title: React.ReactNode; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-xl border border-line bg-surface p-3.5 sm:p-4', className)}>
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </section>
  );
}

export function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-fg">{children}</dd>
    </div>
  );
}

type Errs = Record<string, string>;

/** Runs one step on a pour: local errors first, then the server's under their fields, anything else by the buttons. */
export function useRun(onDone: (d: PourDetail) => void, ok: string) {
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errs>({});
  const [general, setGeneral] = React.useState('');
  const reset = React.useCallback(() => { setErrors({}); setGeneral(''); }, []);
  const run = async (local: Errs, call: () => Promise<PourDetail>) => {
    setGeneral('');
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const out = await call();
      showSuccess(ok);
      onDone(out);
    } catch (e) { const f = fieldErrorsOf(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };
  return { busy, errors, general, run, setErrors, reset };
}

/** A drawer with the usual footer: the error line, Back and the action. */
export function StepDrawer({ open, title, onClose, busy, cta, onSubmit, general, disabled, children }: {
  open: boolean; title: string; onClose: () => void; busy: boolean; cta: string; onSubmit: () => void; general: string; disabled?: boolean; children: React.ReactNode;
}) {
  return (
    <Drawer open={open} onClose={onClose} title={title} maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn onClick={onSubmit} loading={busy} disabled={disabled} className="h-10 px-4">{cta}</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">{children}</div>
    </Drawer>
  );
}

export type ReasonKind = 'cancel' | 'release' | { truckId: number; label: string };

/** Cancel the pour, release a hold, or send a truck back: one reason. */
export function ReasonDialog({ pour, kind, onClose, onDone }: { pour: PourDetail; kind: ReasonKind; onClose: () => void; onDone: (d: PourDetail) => void }) {
  const words = kind === 'cancel'
    ? { title: `Cancel ${pour.number}?`, cta: 'Cancel pour', ok: 'Pour cancelled', label: 'Reason', body: 'The place becomes free for a new pour.', need: 'Say why it is cancelled', danger: true }
    : kind === 'release'
      ? { title: `Release ${pour.number}?`, cta: 'Release hold', ok: 'Hold released', label: 'Why it is fine now', body: 'For example: core test passed, or the structural engineer accepted it.', need: 'Say why it is fine now', danger: false }
      : { title: `Send back ${kind.label}?`, cta: 'Send back', ok: 'Truck sent back', label: 'Why it is sent back', body: 'Its m³ no longer counts in the pour.', need: 'Say why it is sent back', danger: true };
  const s = useRun(onDone, words.ok);
  const [reason, setReason] = React.useState('');
  const key = typeof kind === 'object' ? 'reject_reason' : 'reason';
  const call = () => (kind === 'cancel' ? api.cancel(pour.id, reason.trim())
    : kind === 'release' ? api.release(pour.id, reason.trim())
      : api.setTruck(pour.id, kind.truckId, { status: 'rejected', reject_reason: reason.trim() }));
  const err = s.errors[key];
  return (
    <Dialog open onClose={onClose} title={words.title} maxWidthClassName="max-w-lg"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {(s.general || otherErrors(s.errors, (k) => k === key)) && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{s.general || otherErrors(s.errors, (k) => k === key)}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn variant={words.danger ? 'danger' : 'primary'} loading={s.busy} className="h-10 px-4" onClick={() => void s.run(reason.trim() ? {} : { [key]: words.need }, call)}>{words.cta}</Btn>
        </div>
      )}>
      <div className="space-y-4">
        <p className="text-sm text-fg-muted">{words.body}</p>
        <Field label={words.label} required error={err}>
          <textarea autoFocus rows={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} aria-label={words.label} className={areaCls(err)} />
        </Field>
      </div>
    </Dialog>
  );
}
