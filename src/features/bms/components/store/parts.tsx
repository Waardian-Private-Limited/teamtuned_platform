'use client';

import React from 'react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { Entry, TxnKind } from '../../api/materials.api';
import { qtyText } from '../../constants/commercial.constants';
import { STORE_VIEW_PERMS, TXN_LABEL, TXN_SIGN } from '../../constants/materials.constants';

// Pieces shared by the site store screens.

/** Site store pages: BMS (from the layout) and one of the store rights (org admins always). */
export function StoreGuard({ children }: { children: React.ReactNode }) {
  const base = useQsBase();
  return (
    <RouteGuard requiredPermissions={STORE_VIEW_PERMS} requireAny fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      {children}
    </RouteGuard>
  );
}

/** "840 kg". */
export const withUnit = (v: number | null | undefined, unit: string) => (v === null || v === undefined ? '—' : `${qtyText(v)} ${unit}`);

/** Stock change of a register row: "+12 kg" / "−5 kg". */
export function signedQty(t: Pick<Entry, 'kind' | 'quantity' | 'material'>) {
  const v = TXN_SIGN[t.kind] * t.quantity;
  return `${v < 0 ? '−' : '+'}${qtyText(Math.abs(v))} ${t.material.unit}`;
}

/** Monochrome: in is solid ink, out is an outline, count difference is dashed; void is struck through. */
export function TxnKindTag({ kind, void: isVoid }: { kind: TxnKind; void?: boolean }) {
  const into = TXN_SIGN[kind] > 0 && kind !== 'adjust';
  return (
    <span className={cx('inline-flex items-center whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      isVoid ? 'border-line bg-bg-subtle text-fg-muted line-through'
        : kind === 'adjust' ? 'border-dashed border-fg/60 bg-surface text-fg'
          : into ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-fg/70 bg-surface text-fg')}>
      {TXN_LABEL[kind] || kind}
    </span>
  );
}

/** Who or where: the company, the other site, or the own team. */
export function partyText(t: Pick<Entry, 'kind' | 'party' | 'other_site' | 'free_issue'>) {
  if (t.kind === 'transfer_out') return t.other_site ? `To ${t.other_site.name}` : '—';
  if (t.kind === 'transfer_in') return t.other_site ? `From ${t.other_site.name}` : '—';
  if (t.kind === 'inward') return t.party ? `${t.party.name}${t.free_issue ? ' (free from client)' : ''}` : '—';
  if (t.kind === 'issue' || t.kind === 'return') return t.party?.name || 'Own team';
  return '—';
}
