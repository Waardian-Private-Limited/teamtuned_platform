import type { BillingMode, BoqSource, ContractStatus, Direction } from '../api/commercial.api';

/** Who sees BOQ, estimates and contracts (org admins always). */
export const COMMERCIAL_VIEW_PERMS = ['BMS_COMMERCIAL_VIEW', 'BMS_COMMERCIAL_MANAGE', 'BMS_ADMIN'];
/** Who changes them (org admins always). */
export const COMMERCIAL_MANAGE_PERMS = ['BMS_COMMERCIAL_MANAGE'];
export const COMMERCIAL_FEATURE = 'BMS_COMMERCIAL_FEATURE';

export const DIRECTION_LABEL: Record<Direction, string> = { receivable: 'We bill them', payable: 'They bill us' };
export const DIRECTION_HINT: Record<Direction, string> = {
  receivable: 'The client or buyer pays us for this work',
  payable: 'We pay a contractor, supplier, consultant or lab',
};

export const MODE_LABEL: Record<BillingMode, string> = { item: 'By item', stage: 'By stage', both: 'Both' };
export const MODE_HINT: Record<BillingMode, string> = {
  item: 'Quantity done × rate, for each BOQ item',
  stage: 'A share of the value of each slab when a stage is approved',
  both: 'Some items by quantity, and stage shares on top',
};

export const CONTRACT_STATUS_LABEL: Record<ContractStatus, string> = { draft: 'Draft', active: 'Active', closed: 'Closed' };

export const sourceText = (source: BoqSource, grade: string | null) =>
  (source === 'pour' ? `Counted from pours of grade ${grade || '—'}` : 'Measured (from phase 5)');

const fmt = (v: number, digits: number) => v.toLocaleString('en-IN', { maximumFractionDigits: digits });
/** ₹ with Indian grouping: 1234567.5 → "₹12,34,567.5". */
export const inr = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : `₹${fmt(Number(v), 2)}`);
/** A quantity with Indian grouping, up to 3 decimals. */
export const qtyText = (v: number | null | undefined) => (v === null || v === undefined || Number.isNaN(Number(v)) ? '—' : fmt(Number(v), 3));
/** "+12" / "−34" / "0". */
export const signed = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v > 0 ? `+${qtyText(v)}` : v < 0 ? `−${qtyText(-v)}` : '0');
export const pctText = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${fmt(Number(v), 1)}%`);

/** A number input's text as a number, or null when empty (NaN stays NaN so the field can say what is wrong). */
export const numOrNull = (s: string) => (s.trim() === '' ? null : Number(s));
