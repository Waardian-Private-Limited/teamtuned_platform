'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { Dialog } from '@/components/ui/Dialog';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as commercial from '../../api/commercial.api';
import * as billing from '../../api/billing.api';
import { meta as poursMeta } from '../../api/concrete.api';
import type { BillStatus, MeasurementStatus } from '../../api/billing.api';
import type { Direction } from '../../api/commercial.api';
import { COMMERCIAL_FEATURE } from '../../constants/commercial.constants';
import { BILL_STATUS_LABEL, MEASUREMENT_STATUS_LABEL } from '../../constants/billing.constants';
import { otherErrors } from '../ui';

// Pieces shared by the measurement and bill screens.

export const mini = 'border-b border-line/60 px-2 py-2 text-left align-top text-xs sm:text-[13px]';
export const miniHead = 'border-b border-line px-2 py-2 text-left text-[11px] font-semibold uppercase tracking-wider text-fg-muted';
export const red = 'text-[var(--tt-danger)]';

/**
 * BMS Commercial billing pages: the feature, then (for lists) one of `perms`. Detail pages pass no perms: an approver
 * named by an Approval Flow opens them from the inbox, and the server decides what they see.
 */
export function BillingGuard({ perms, children }: { perms?: string[]; children: React.ReactNode }) {
  const base = useQsBase();
  return (
    <RouteGuard requiredFeature={COMMERCIAL_FEATURE} requiredPermissions={perms || []} requireAny
      fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      {children}
    </RouteGuard>
  );
}

/** Monochrome: waiting is grey with a dot, certified is solid ink, sent back is dashed, rejected is red. */
export function MeasurementStatusPill({ status }: { status: MeasurementStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'draft' && 'border-dashed border-fg/60 bg-surface text-fg',
      status === 'submitted' && 'border-line bg-bg-subtle text-fg',
      status === 'certified' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'rejected' && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]')}>
      {status === 'submitted' && <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />}
      {status === 'certified' && <Check className="h-3 w-3" />}
      {MEASUREMENT_STATUS_LABEL[status]}
    </span>
  );
}

/** Monochrome: draft dashed, waiting grey, approved / certified outlined ink, paid solid ink, void struck through. */
export function BillStatusPill({ status }: { status: BillStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'draft' && 'border-dashed border-fg/60 bg-surface text-fg',
      status === 'submitted' && 'border-line bg-bg-subtle text-fg',
      (status === 'approved' || status === 'certified') && 'border-fg/80 bg-surface text-fg',
      status === 'paid' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'void' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {status === 'submitted' && <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />}
      {(status === 'certified' || status === 'paid') && <Check className="h-3 w-3" />}
      {BILL_STATUS_LABEL[status]}
    </span>
  );
}

/** Quantity with its unit; a stage counts levels. */
export const unitOf = (m: { kind: 'item' | 'stage'; item?: { unit: string } | null }) => (m.kind === 'stage' ? 'level' : m.item?.unit || '');
/** "1.1 · RCC M25 slabs" or the stage name. */
export const workOf = (m: { kind: 'item' | 'stage'; item?: { code: string; description: string } | null; stage?: { name: string } | null }) =>
  (m.kind === 'stage' ? m.stage?.name || 'Stage' : m.item ? `${m.item.code} · ${m.item.description}` : '—');

/** Sites the person reaches (from the pours meta: open to everyone at a site). */
export async function sitesInReach() {
  return (await poursMeta()).sites;
}

export interface ContractOption { id: number; number: string; title: string; direction: Direction; party: string; siteId: number | null }

/**
 * Measurement screens: contracts to pick from (active ones, or with `all` every one). The contracts list needs the
 * commercial view right; without it, the measurement form of the site (needs the measure right, active only) is the
 * fallback. Empty when neither answers. Bill screens use GET /bills/form instead.
 */
export async function contractOptions(siteId: number | null, { all = false }: { all?: boolean } = {}): Promise<ContractOption[]> {
  try {
    const r = await commercial.contracts({ site_id: siteId, status: all ? null : 'active' });
    return r.items.map((c) => ({ id: c.id, number: c.number, title: c.title, direction: c.direction, party: c.party.name, siteId: c.site.id }));
  } catch {
    if (!siteId) return [];
    try {
      const f = await billing.measurementForm(siteId);
      return f.contracts.map((c) => ({ id: c.id, number: c.number, title: c.title, direction: c.direction, party: c.party.name, siteId }));
    } catch { return []; }
  }
}

type Errs = Record<string, string>;

/** Runs one step: local errors first, then the server's under their fields, anything else by the buttons. */
export function useStep<T>(onDone: (d: T) => void, ok: string) {
  const [busy, setBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Errs>({});
  const [general, setGeneral] = React.useState('');
  const reset = React.useCallback(() => { setErrors({}); setGeneral(''); }, []);
  const run = async (local: Errs, call: () => Promise<T>) => {
    setGeneral('');
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const out = await call();
      if (ok) showSuccess(ok);
      onDone(out);
    } catch (e) { const f = fieldErrorsOf(e); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  };
  return { busy, errors, general, run, setErrors, reset };
}

export interface ReasonWords { title: string; body?: string; label: string; cta: string; ok: string; need?: string; danger?: boolean }

/**
 * Approve (note optional), send back, reject or void (reason required): one text box. `need` empty: the note is optional.
 */
export function ReasonDialog<T>({ words, onClose, onDone, call, field = 'reason' }: {
  words: ReasonWords; onClose: () => void; onDone: (d: T) => void; call: (text: string) => Promise<T>; field?: string;
}) {
  const s = useStep<T>(onDone, words.ok);
  const [text, setText] = React.useState('');
  const err = s.errors[field] || s.errors.note;
  const rest = s.general || otherErrors(s.errors, (k) => k === field || k === 'note');
  return (
    <Dialog open onClose={onClose} title={words.title} maxWidthClassName="max-w-lg"
      footer={(
        <div className="flex w-full flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn variant={words.danger ? 'danger' : 'primary'} loading={s.busy} className="h-10 px-4"
            onClick={() => void s.run(words.need && !text.trim() ? { [field]: words.need } : {}, () => call(text.trim()))}>{words.cta}</Btn>
        </div>
      )}>
      <div className="space-y-4">
        {words.body && <p className="text-sm text-fg-muted">{words.body}</p>}
        <Field label={words.label} required={Boolean(words.need)} error={err}>
          <textarea autoFocus rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} aria-label={words.label} className={areaCls(err)} />
        </Field>
      </div>
    </Dialog>
  );
}

/** Approve / send back / reject words, for a measurement or a bill. */
export function decisionWords(kind: 'approve' | 'send_back' | 'reject', what: string): ReasonWords {
  if (kind === 'approve') return { title: `Approve this ${what}?`, label: 'Note', cta: 'Approve', ok: 'Approved' };
  if (kind === 'send_back') return { title: `Send back this ${what}?`, body: 'It goes back to be fixed and sent again.', label: 'What to fix', cta: 'Send back', ok: 'Sent back', need: 'Say what to fix' };
  return { title: `Reject this ${what}?`, body: 'This cannot be undone.', label: 'Why', cta: 'Reject', ok: 'Rejected', need: 'Say why it is rejected', danger: true };
}
