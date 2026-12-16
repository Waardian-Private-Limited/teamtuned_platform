'use client';

import React from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Check } from 'lucide-react';
import { cx } from '@/theme/tokens';
import RouteGuard from '@/components/auth/RouteGuard';
import { Field } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { ContractStatus } from '../../api/commercial.api';
import { COMMERCIAL_FEATURE, COMMERCIAL_MANAGE_PERMS, COMMERCIAL_VIEW_PERMS, CONTRACT_STATUS_LABEL } from '../../constants/commercial.constants';
import { PickOne } from '../ui';

// Pieces shared by the BMS commercial screens (BOQ, estimates, contracts) and the progress grid.

/** BMS Commercial pages: the feature, then view (or manage) rights. Org admins always pass. */
export function CommercialGuard({ manage, children }: { manage?: boolean; children: React.ReactNode }) {
  const base = useQsBase();
  return (
    <RouteGuard requiredFeature={COMMERCIAL_FEATURE} requiredPermissions={manage ? COMMERCIAL_MANAGE_PERMS : COMMERCIAL_VIEW_PERMS} requireAny
      fallbackPath={base.startsWith('/employee') ? '/employee' : '/org-admin'}>
      {children}
    </RouteGuard>
  );
}

/** The site (and any extra keys) kept in the address, so going back and sharing a link return to the same place. */
export function useUrlState<K extends string>(keys: K[]) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const values = Object.fromEntries(keys.map((k) => [k, params.get(k) || null])) as Record<K, string | null>;
  const set = React.useCallback((next: Partial<Record<K, string | number | null>>) => {
    const q = new URLSearchParams(params.toString());
    for (const [k, v] of Object.entries(next) as [K, string | number | null][]) {
      if (v === null || v === undefined || v === '') q.delete(k); else q.set(k, String(v));
    }
    router.replace(`${pathname}${q.toString() ? `?${q}` : ''}`, { scroll: false });
  }, [params, pathname, router]);
  return [values, set] as const;
}

/** Site picker: chips for a few sites, a list for many. Picks the only site by itself. */
export function SitePicker({ sites, value, onChange, loading }: {
  sites: { id: number; name: string; code?: string | null }[]; value: number | null; onChange: (id: number) => void; loading?: boolean;
}) {
  React.useEffect(() => { if (!value && sites.length === 1) onChange(sites[0].id); }, [value, sites.length]); // eslint-disable-line react-hooks/exhaustive-deps
  if (loading && !sites.length) return <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />;
  if (sites.length <= 1) return null;
  return (
    <Field label="Site">
      <PickOne<number> label="Site" value={value} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={onChange} />
    </Field>
  );
}

/** Monochrome: draft is an outline, active is solid ink, closed is grey. */
export function ContractStatusPill({ status }: { status: ContractStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'draft' && 'border-dashed border-fg/60 bg-surface text-fg',
      status === 'active' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'closed' && 'border-line bg-bg-subtle text-fg-muted')}>
      {status === 'active' && <Check className="h-3 w-3" />}
      {CONTRACT_STATUS_LABEL[status]}
    </span>
  );
}

/** A small grey tag. */
export function Tag({ children, strong }: { children: React.ReactNode; strong?: boolean }) {
  return (
    <span className={cx('inline-flex items-center whitespace-nowrap rounded-md border px-1.5 py-0.5 text-[10px] font-semibold',
      strong ? 'border-fg/70 text-fg' : 'border-line bg-bg-subtle text-fg-muted')}>
      {children}
    </span>
  );
}

/** A number box for quantities and percentages (no spinner arrows). */
export function NumInput({ value, onChange, error, label, placeholder, suffix, className, autoFocus }: {
  value: string; onChange: (v: string) => void; error?: string; label: string; placeholder?: string; suffix?: string; className?: string; autoFocus?: boolean;
}) {
  return (
    <div className={cx('flex h-10 items-center gap-1.5 rounded-lg border bg-surface px-3 focus-within:ring-1',
      error ? 'border-[var(--tt-danger)] focus-within:ring-[var(--tt-danger)]' : 'border-line focus-within:border-[var(--tt-primary)] focus-within:ring-[var(--tt-primary)]', className)}>
      <input type="text" inputMode="decimal" value={value} aria-label={label} aria-invalid={Boolean(error)} placeholder={placeholder} autoFocus={autoFocus}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        className="w-full min-w-0 border-none bg-transparent text-right text-sm tabular-nums text-fg outline-none focus:ring-0" />
      {suffix && <span className="text-xs font-semibold text-fg-muted">{suffix}</span>}
    </div>
  );
}

/** A ₹ box that takes text (so an empty box stays empty). */
export function RupeeInput({ value, onChange, error, label, placeholder = '0', className }: {
  value: string; onChange: (v: string) => void; error?: string; label: string; placeholder?: string; className?: string;
}) {
  return (
    <div className={cx('flex h-10 items-center gap-1.5 rounded-lg border bg-surface px-3 focus-within:ring-1',
      error ? 'border-[var(--tt-danger)] focus-within:ring-[var(--tt-danger)]' : 'border-line focus-within:border-[var(--tt-primary)] focus-within:ring-[var(--tt-primary)]', className)}>
      <span className="text-xs font-semibold text-fg-muted">₹</span>
      <input type="text" inputMode="decimal" value={value} aria-label={label} aria-invalid={Boolean(error)} placeholder={placeholder}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        className="w-full min-w-0 border-none bg-transparent text-right text-sm tabular-nums text-fg outline-none focus:ring-0" />
    </div>
  );
}

/** Text for a number box: '' for null. */
export const numStr = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));
