import type { ExtraWorkPay } from '../../types/payrollRuns.model';
import { days, money } from '../../utils/format';
import { SectionCard } from './controls';

const LABEL: Record<ExtraWorkPay['type'], string> = {
  overtime: 'Overtime',
  night_ot: 'Night overtime',
  off_day: 'Holiday & week-off work',
};

/**
 * Extra work paid in this salary: hours (or days) and amount per kind. The amounts are already in the earnings; each
 * day's line there shows how it was priced.
 */
export function ExtraWorkCard({ items }: { items: ExtraWorkPay[] }) {
  if (!items.length) return null;
  const total = items.reduce((s, e) => s + e.amount, 0);
  return (
    <SectionCard title="Overtime & extra work pay" aside={<span className="text-xs font-bold tabular-nums text-fg">{money(total, true)}</span>}>
      <div className="divide-y divide-line">
        {items.map((e) => (
          <div key={e.type} className="grid grid-cols-[1fr_auto_auto] items-baseline gap-x-4 px-4 py-2 text-xs">
            <span className="font-semibold text-fg">{LABEL[e.type]}</span>
            <span className="tabular-nums text-fg-muted">{e.quantity ? `${days(e.quantity)} ${e.unit === 'days' ? (e.quantity === 1 ? 'day' : 'days') : 'h'}` : '—'}</span>
            <span className="tabular-nums font-semibold text-fg">{money(e.amount, true)}</span>
          </div>
        ))}
      </div>
    </SectionCard>
  );
}
