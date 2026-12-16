'use client';

import { cx } from '@/theme/tokens';
import type { Adjustment, BillTotals } from '../../api/billing.api';
import { inr, pctText } from '../../constants/commercial.constants';

/** Rows of the totals block: work value, GST, the deductions (material recovery too), each adjustment, net. Zero deductions are left out. */
export function totalsRows(t: BillTotals, adjustments: Adjustment[]): { label: string; amount: number; minus?: boolean; net?: boolean }[] {
  return [
    { label: 'Work value this bill', amount: t.gross },
    { label: `GST ${pctText(t.gst_pct)}`, amount: t.gst },
    ...(t.retention ? [{ label: `Less retention ${pctText(t.retention_pct)}`, amount: t.retention, minus: true }] : []),
    ...(t.advance_recovery ? [{ label: 'Less advance recovered', amount: t.advance_recovery, minus: true }] : []),
    ...(t.tds ? [{ label: `Less TDS ${pctText(t.tds_pct)}`, amount: t.tds, minus: true }] : []),
    ...(t.recoveries ? [{ label: 'Less material recovery', amount: t.recoveries, minus: true }] : []),
    ...adjustments.map((a) => ({ label: a.amount < 0 ? `Less ${a.label}` : a.label, amount: Math.abs(a.amount), minus: a.amount < 0 })),
    { label: 'Net', amount: t.net, net: true },
  ];
}

export function TotalsTable({ totals, adjustments, className }: { totals: BillTotals; adjustments: Adjustment[]; className?: string }) {
  return (
    <table className={cx('w-full max-w-md border-separate border-spacing-0 sm:ml-auto', className)}>
      <tbody>
        {totalsRows(totals, adjustments).map((r, i) => (
          <tr key={`${i}-${r.label}`}>
            <th className={cx('px-2 py-1.5 text-left text-xs font-medium text-fg-muted sm:text-[13px]', r.net && 'border-t-2 border-fg pt-2 text-sm font-bold text-fg')}>{r.label}</th>
            <td className={cx('whitespace-nowrap px-2 py-1.5 text-right text-xs tabular-nums text-fg sm:text-[13px]', r.net && 'border-t-2 border-fg pt-2 text-base font-extrabold')}>
              {r.minus ? `− ${inr(r.amount)}` : inr(r.amount)}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
