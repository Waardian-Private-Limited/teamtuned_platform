'use client';

import React from 'react';
import Link from 'next/link';
import { HandCoins, Unlock } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Btn, Stat } from '@/features/performance/components/ui';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import { messageOf, statusOf } from '@/lib/api/errors';
import * as api from '../../api/billing.api';
import type { Ledger, PaymentKind } from '../../api/billing.api';
import { PAY_MODE_LABEL, paymentKindLabel } from '../../constants/billing.constants';
import { inr } from '../../constants/commercial.constants';
import { Box } from '../pours/parts';
import { BillStatusPill, mini, miniHead } from './parts';
import { PaymentDrawer } from './PaymentDrawers';

/**
 * Bills and payments of a contract: what is billed, paid and due, retention and advance; the bills and the payments;
 * release retention and give (or receive) an advance. Hidden when the person cannot see bills.
 */
export function LedgerSection({ contractId }: { contractId: number }) {
  const base = useQsBase();
  const [data, setData] = React.useState<Ledger | null>(null);
  const [error, setError] = React.useState('');
  const [hidden, setHidden] = React.useState(false);
  const [paying, setPaying] = React.useState<PaymentKind | null>(null);
  React.useEffect(() => {
    let live = true;
    setData(null); setError(''); setHidden(false);
    api.ledger(contractId).then((d) => { if (live) setData(d); }).catch((e) => {
      if (!live) return;
      // No right to see bills: nothing to show.
      if (statusOf(e) === 403) setHidden(true); else setError(messageOf(e));
    });
    return () => { live = false; };
  }, [contractId]);

  if (hidden) return null;
  if (error) return <Box title="Bills and payments"><p className="text-sm text-[var(--tt-danger)]">{error}</p></Box>;
  if (!data) return <div className="h-40 animate-pulse rounded-xl bg-bg-subtle" />;

  const { ledger: l, contract: c, bills, payments, can } = data;
  const receivable = c.direction === 'receivable';
  const advanceOpen = Math.max(0, Math.round((c.advance_amount - l.advance_given) * 100) / 100);

  return (
    <Box title="Bills and payments"
      right={can.bill ? (
        <span className="flex flex-wrap gap-2">
          {l.retention_left > 0 && <Btn variant="secondary" size="sm" icon={Unlock} onClick={() => setPaying('retention')}>Release retention</Btn>}
          {advanceOpen > 0 && <Btn variant="secondary" size="sm" icon={HandCoins} onClick={() => setPaying('advance')}>{receivable ? 'Advance received' : 'Give advance'}</Btn>}
        </span>
      ) : undefined}>
      <div className="grid gap-2 sm:grid-cols-3">
        <Stat label="Billed" value={inr(l.net)} note={`${l.bills} bill${l.bills === 1 ? '' : 's'} · work ${inr(l.gross)}`} />
        <Stat label={receivable ? 'Received' : 'Paid'} value={inr(l.paid)} />
        <Stat label="Due" value={inr(l.due)} />
        <Stat label="Retention" value={inr(l.retention_left)} note={`Held ${inr(l.retention_held)} · released ${inr(l.retention_released)}`} />
        <Stat label="Advance left to recover" value={inr(l.advance_left)} note={`${receivable ? 'Received' : 'Given'} ${inr(l.advance_given)} of ${inr(c.advance_amount)} · recovered ${inr(l.advance_recovered)}`} />
      </div>
      <p className="mt-2 text-[11px] text-fg-muted">Counts approved, certified and paid bills.</p>

      <h4 className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Bills · {bills.length}</h4>
      {!bills.length ? <p className="text-xs text-fg-muted">No bills yet.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[620px] border-separate border-spacing-0">
            <thead><tr><th className={miniHead}>Bill</th><th className={miniHead}>Date</th><th className={cx(miniHead, 'text-right')}>Net</th><th className={cx(miniHead, 'text-right')}>Due</th><th className={miniHead}>Status</th></tr></thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id}>
                  <td className={mini}><Link href={`${base}/bills/${b.id}`} className="font-semibold underline-offset-2 hover:underline">{b.number}</Link><span className="text-fg-muted"> · RA {b.ra_no}</span></td>
                  <td className={cx(mini, 'whitespace-nowrap text-fg-muted')}>{shortDate(b.bill_date)}</td>
                  <td className={cx(mini, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{inr(b.totals.net)}</td>
                  <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{inr(b.due)}</td>
                  <td className={mini}><BillStatusPill status={b.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <h4 className="mb-1 mt-4 text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{receivable ? 'Money received' : 'Payments'} · {payments.length}</h4>
      {!payments.length ? <p className="text-xs text-fg-muted">None yet.</p> : (
        <ul className="divide-y divide-line/60">
          {payments.map((p) => (
            <li key={p.id} className="flex flex-wrap items-start gap-3 py-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm text-fg"><span className="font-semibold tabular-nums">{inr(p.amount)}</span><span className="text-fg-muted"> · {paymentKindLabel(p.kind, c.direction)}</span>
                  {p.bill && <> · <Link href={`${base}/bills/${p.bill.id}`} className="underline-offset-2 hover:underline">{p.bill.number}</Link></>}</p>
                <p className="text-[11px] text-fg-muted">{shortDate(p.paid_on)} · {PAY_MODE_LABEL[p.mode] || p.mode}{p.reference ? ` · ${p.reference}` : ''}{p.created_by?.name ? ` · by ${p.created_by.name}` : ''}</p>
                {p.note && <p className="mt-0.5 whitespace-pre-wrap text-xs text-fg">{p.note}</p>}
              </div>
              {p.proof?.length > 0 && <PhotoGrid photos={p.proof} size="xs" />}
            </li>
          ))}
        </ul>
      )}

      {can.bill && paying && (
        <PaymentDrawer open contractId={c.id} direction={c.direction} kind={paying} max={paying === 'retention' ? l.retention_left : advanceOpen}
          onClose={() => setPaying(null)} onDone={(d) => { setPaying(null); setData(d); }} />
      )}
    </Box>
  );
}
