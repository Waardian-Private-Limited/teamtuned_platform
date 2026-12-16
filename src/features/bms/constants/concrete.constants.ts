import type { CuringMethod, PourStatus, PourStatusFilter, TruckWarning } from '../api/concrete.api';

export const METHOD_LABEL: Record<CuringMethod, string> = {
  ponding: 'Ponding', wet_hessian: 'Wet hessian / gunny bags', sprinkling: 'Water sprinkling', compound: 'Curing compound', membrane: 'Plastic sheet',
};

export const POUR_STATUS_LABEL: Record<PourStatus, string> = { pouring: 'Pouring', done: 'Done', on_hold: 'On hold', cancelled: 'Cancelled' };

/** The boxes on top of the pours list. */
export const POUR_BOXES: { value: PourStatusFilter | 'all'; label: string; empty: string }[] = [
  { value: 'active', label: 'Going on', empty: 'No pour going on' },
  { value: 'done', label: 'Done', empty: 'No finished pours yet' },
  { value: 'on_hold', label: 'On hold', empty: 'No pour on hold' },
  { value: 'all', label: 'All', empty: 'No pours yet' },
];

export const CUBE_SIZES = [100, 150];

/** Under this share of the planned quantity, finishing needs a reason. */
export const SHORTFALL_SHARE = 0.95;

export function warningText(w: TruckWarning): string {
  return w.code === 'late' ? `Late ${w.minutes} min (limit ${w.limit})` : `Slump ${w.value} (${w.min}–${w.max})`;
}

/** 12.5 → "12.5", 12 → "12". */
export const m3 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${Number(v).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
export const n2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);
