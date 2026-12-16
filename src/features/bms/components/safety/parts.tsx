'use client';

import React from 'react';
import { AlertTriangle, Check, Clock, Minus, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { meta, upload } from '../../api/inspections.api';
import type { CheckAnswer, DocState, PermitState } from '../../api/safety.api';
import { DOC_STATE_LABEL, PERMIT_STATE_LABEL } from '../../constants/safety.constants';

// Pieces shared by the permit, toolbox talk, document register and slab record screens.

/**
 * BMS pages of phase 7: the feature, then (for lists) one of `perms`. Detail pages of permits pass no perms: an approver
 * named by an Approval Flow opens them from the inbox, and the server decides what they see.
 */
export function SafetyGuard({ perms, children }: { perms?: string[]; children: React.ReactNode }) {
  const base = useQsBase();
  return (
    <RouteGuard requiredFeature="BMS_FEATURE" requiredPermissions={perms || []} requireAny
      fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      {children}
    </RouteGuard>
  );
}

const pill = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold';

/** Monochrome: waiting grey with a dot, approved outlined, active solid ink, time over red, closed outlined with a tick, rejected red, cancelled struck. */
export function PermitStatePill({ state }: { state: PermitState }) {
  return (
    <span className={cx(pill,
      state === 'requested' && 'border-line bg-bg-subtle text-fg',
      state === 'approved' && 'border-fg/70 bg-surface text-fg',
      state === 'active' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      (state === 'expired' || state === 'rejected') && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
      state === 'closed' && 'border-line bg-surface text-fg-muted',
      state === 'cancelled' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {state === 'requested' && <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />}
      {state === 'active' && <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--tt-on-primary)]" />}
      {state === 'approved' && <Clock className="h-3 w-3" />}
      {state === 'expired' && <AlertTriangle className="h-3 w-3" />}
      {state === 'closed' && <Check className="h-3 w-3" />}
      {PERMIT_STATE_LABEL[state]}
    </span>
  );
}

/** Monochrome: valid solid ink, ending soon dashed, ended and failed red, old revision and removed grey. */
export function DocStatePill({ state }: { state: DocState }) {
  return (
    <span className={cx(pill,
      state === 'valid' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      state === 'expiring' && 'border-dashed border-fg/70 bg-surface text-fg',
      (state === 'expired' || state === 'failed') && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
      state === 'superseded' && 'border-line bg-bg-subtle text-fg-muted',
      state === 'removed' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {state === 'valid' && <Check className="h-3 w-3" />}
      {state === 'expiring' && <Clock className="h-3 w-3" />}
      {(state === 'expired' || state === 'failed') && <AlertTriangle className="h-3 w-3" />}
      {DOC_STATE_LABEL[state]}
    </span>
  );
}

/** Big OK / Not OK / Not needed buttons for one safety check. Not OK is red. */
export function CheckButtons({ value, onChange, error, label }: { value: CheckAnswer | null; onChange: (v: CheckAnswer) => void; error?: string; label: string }) {
  const opts: { v: CheckAnswer; t: string; Icon: typeof Check }[] = [{ v: 'ok', t: 'OK', Icon: Check }, { v: 'not_ok', t: 'Not OK', Icon: X }, { v: 'na', t: 'Not needed', Icon: Minus }];
  return (
    <div role="radiogroup" aria-label={label} aria-invalid={Boolean(error)} className="grid grid-cols-3 gap-2">
      {opts.map(({ v, t, Icon }) => {
        const on = value === v;
        return (
          <button key={v} type="button" role="radio" aria-checked={on} onClick={() => onChange(v)}
            className={cx('flex h-11 items-center justify-center gap-1.5 rounded-lg border text-xs font-bold transition-colors sm:text-sm',
              on && v === 'ok' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
              on && v === 'not_ok' && 'border-[var(--tt-danger)] bg-[var(--tt-danger)] text-white',
              on && v === 'na' && 'border-fg bg-bg-subtle text-fg',
              !on && (error ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle'))}>
            <Icon className="h-4 w-4" />{t}
          </button>
        );
      })}
    </div>
  );
}

/** A photo or PDF through the BMS upload flow. */
export const uploadFile = (f: File) => upload(f);
export const newUuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);

/** Sites in reach, and the towers / levels of one site (from the inspections meta, open to everyone in BMS). */
export function useSitePlaces(siteId: number | null) {
  const m = useAsync(() => meta(siteId), [siteId]);
  const sites = m.data?.sites || [];
  const locations = siteId && m.data?.site?.id === siteId ? m.data.layout.locations : [];
  return { sites, locations, loading: m.loading, error: m.error };
}

/** "<from> to <until>", each written by `fmt`. */
export function windowText(from: string | null, to: string | null, fmt: (iso: string) => string): string {
  if (!from && !to) return '—';
  return `${from ? fmt(from) : '—'} to ${to ? fmt(to) : '—'}`;
}
