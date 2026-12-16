'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Ban, Check, FileDown, FileSignature, FileSpreadsheet, FileText, IndianRupee, Pencil, Send, Undo2, XCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { LevelStepper } from '@/features/quality-safety/components/CasePage';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { BillDetail } from '../../api/billing.api';
import { PAY_MODE_LABEL, paymentKindLabel } from '../../constants/billing.constants';
import { inr, qtyText } from '../../constants/commercial.constants';
import { Box, Fact } from '../pours/parts';
import { BillFormDrawer } from './BillFormDrawer';
import { exportBill } from './billExcel';
import { ApprovalNotes } from './MeasurementPage';
import { BillStatusPill, decisionWords, mini, miniHead, ReasonDialog, red, workOf } from './parts';
import { CertifyDrawer, PaymentDrawer } from './PaymentDrawers';
import { TotalsTable } from './TotalsTable';

type Decision = 'approve' | 'send_back' | 'reject' | 'void';

function Abstract({ b }: { b: BillDetail }) {
  const payable = b.direction === 'payable';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[760px] border-separate border-spacing-0">
        <thead>
          <tr>
            <th className={miniHead}>Item</th>
            <th className={cx(miniHead, 'text-right')}>Previous</th>
            <th className={cx(miniHead, 'text-right')}>This bill</th>
            <th className={cx(miniHead, 'text-right')}>Up to date</th>
            {payable && <th className={cx(miniHead, 'text-right')}>Claimed</th>}
            <th className={cx(miniHead, 'text-right')}>Rate</th>
            <th className={cx(miniHead, 'text-right')}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {b.lines.map((l) => (
            <tr key={l.key}>
              <td className={mini}>
                <span className="block font-semibold">{l.code ? `${l.code} · ` : ''}<span className="font-normal">{l.description}</span></span>
                <span className="text-[11px] text-fg-muted">{l.unit}</span>
                {l.over_cap && <span className={cx('block text-[11px] font-semibold', red)}>Over the quantity cap</span>}
              </td>
              <td className={cx(mini, 'text-right tabular-nums text-fg-muted')}>{qtyText(l.previous_qty)}</td>
              <td className={cx(mini, 'text-right font-semibold tabular-nums')}>{qtyText(l.this_qty)}</td>
              <td className={cx(mini, 'text-right tabular-nums', l.over_cap && cx('font-semibold', red))}>{qtyText(l.cumulative_qty)}</td>
              {payable && (
                <td className={cx(mini, 'text-right tabular-nums', l.over_claim && cx('font-semibold', red))}>
                  {l.claimed_qty === null || l.claimed_qty === undefined ? <span className="text-fg-muted">—</span> : qtyText(l.claimed_qty)}
                  {l.over_claim && <span className="block text-[11px]">More than certified</span>}
                </td>
              )}
              <td className={cx(mini, 'whitespace-nowrap text-right tabular-nums')}>{inr(l.rate)}</td>
              <td className={cx(mini, 'whitespace-nowrap text-right font-semibold tabular-nums')}>{inr(l.amount)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** One RA bill: header, abstract, totals, measurements, payments, approval, the customer's certification; actions as allowed. */
export function BillPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: b, loading, error, setData, refetch } = useAsync(() => api.bill(id), [id]);
  const [decide, setDecide] = React.useState<Decision | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [certifying, setCertifying] = React.useState(false);
  const [paying, setPaying] = React.useState(false);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [busyFile, setBusyFile] = React.useState<'pdf' | 'tally' | 'xlsx' | null>(null);

  if (loading && !b) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-80 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !b) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Bill not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const can = b.can;
  const receivable = b.direction === 'receivable';
  const tallyOk = can.files && ['approved', 'certified', 'paid'].includes(b.status);
  const file = async (kind: 'pdf' | 'tally' | 'xlsx') => {
    setBusyFile(kind);
    try {
      if (kind === 'pdf') await api.downloadBillPdf(b.id, b.number);
      else if (kind === 'tally') await api.downloadBillTally(b.id, b.number);
      else await exportBill(b);
    } catch (e) { showError(messageOf(e)); } finally { setBusyFile(null); }
  };
  const submit = () => setConfirm({
    title: `Send ${b.number} for approval?`, body: 'It can no longer be changed unless it is sent back.', cta: 'Send',
    run: async () => {
      try { setData(await api.submitBill(b.id)); showSuccess('Sent for approval'); } catch (e) {
        const f = fieldErrorsOf(e); showError(f.general || Object.values(f.fields)[0] || messageOf(e));
      }
    },
  });
  const decideCall = (text: string) => (decide === 'approve' ? api.approveBill(b.id, text) : decide === 'send_back' ? api.sendBackBill(b.id, text)
    : decide === 'reject' ? api.rejectBill(b.id, text) : api.voidBill(b.id, text));
  const words = decide === 'void'
    ? { title: `Void ${b.number}?`, body: 'Its measurements go back for the next bill. This cannot be undone.', label: 'Why', cta: 'Void bill', ok: 'Bill voided', need: 'Say why', danger: true }
    : decide ? decisionWords(decide, 'bill') : null;
  const hasApproval = Boolean(b.approval && b.approval.steps.length);
  const cert = b.certification;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={`${base}/bills`} aria-label="Back to bills" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{b.number}</h1>
                <span className="rounded-md border border-fg/70 px-1.5 py-0.5 text-[11px] font-bold text-fg">RA {b.ra_no}</span>
                <BillStatusPill status={b.status} />
              </div>
              <p className="text-sm text-fg"><span className="text-fg-muted">{receivable ? 'To' : 'From'} </span><span className="font-semibold">{b.party.name}</span>{b.their_number && <span className="text-fg-muted"> · their bill {b.their_number}</span>}</p>
              <p className="text-xs text-fg sm:text-[13px]">
                <Link href={`${base}/contracts/${b.contract.id}`} className="font-semibold underline-offset-2 hover:underline">{b.contract.number}</Link>
                <span className="text-fg-muted"> · {b.contract.title} · {b.site.name}</span>
              </p>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-fg-muted sm:text-xs">
                <span>Bill date <span className="font-semibold text-fg">{shortDate(b.bill_date)}</span></span>
                <span>Work up to <span className="font-semibold text-fg">{shortDate(b.period_to)}</span></span>
                {b.created_by && <span>Made by <span className="font-semibold text-fg">{b.created_by.name}</span></span>}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {can.approve && <Btn icon={Check} onClick={() => setDecide('approve')} className="h-10 px-4">Approve</Btn>}
            {can.send_back && <Btn variant="secondary" icon={Undo2} onClick={() => setDecide('send_back')} className="h-10">Send back</Btn>}
            {can.reject && <Btn variant="secondary" icon={XCircle} onClick={() => setDecide('reject')} className="h-10">Reject</Btn>}
            {can.edit && <Btn variant="secondary" icon={Pencil} onClick={() => setEditing(true)} className="h-10">Edit</Btn>}
            {can.submit && <Btn icon={Send} onClick={submit} className="h-10 px-4">Send for approval</Btn>}
            {can.certify && <Btn icon={FileSignature} onClick={() => setCertifying(true)} className="h-10 px-4">Customer certified</Btn>}
            {can.pay && <Btn icon={IndianRupee} onClick={() => setPaying(true)} className="h-10 px-4">{receivable ? 'Money received' : 'Record payment'}</Btn>}
            {can.void && <Btn variant="secondary" icon={Ban} onClick={() => setDecide('void')} className="h-10">Void</Btn>}
          </div>
        </div>
        {(can.files || b.lines.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">Download</span>
            {can.files && <Btn size="sm" variant="secondary" icon={FileText} loading={busyFile === 'pdf'} onClick={() => void file('pdf')}>PDF</Btn>}
            <Btn size="sm" variant="secondary" icon={FileSpreadsheet} loading={busyFile === 'xlsx'} onClick={() => void file('xlsx')}>Excel</Btn>
            {tallyOk && <Btn size="sm" variant="secondary" icon={FileDown} loading={busyFile === 'tally'} onClick={() => void file('tally')}>Tally XML</Btn>}
          </div>
        )}
        {hasApproval && <div className="border-t border-line pt-3"><LevelStepper approval={b.approval!} /></div>}
      </header>

      {b.status === 'void' && b.void_reason && <Box title="Void"><p className="whitespace-pre-wrap text-sm text-fg">{b.void_reason}</p></Box>}

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <Box title={`Abstract · ${b.lines.length} line${b.lines.length === 1 ? '' : 's'}`}>
            {b.lines.length ? <Abstract b={b} /> : <p className="text-xs text-fg-muted">No lines.</p>}
            <div className="mt-3"><TotalsTable totals={b.totals} adjustments={b.adjustments} /></div>
          </Box>

          <Box title={`Measurements · ${b.measurements.length}`}>
            {!b.measurements.length ? <p className="text-xs text-fg-muted">None.</p> : (
              <ul className="divide-y divide-line/60">
                {b.measurements.map((m) => (
                  <li key={m.id}>
                    <Link href={`${base}/measurements/${m.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-bg-subtle">
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-fg">{m.number}</span>
                        <span className="block truncate text-[11px] text-fg-muted">{workOf({ kind: m.stage ? 'stage' : 'item', item: m.item, stage: m.stage })} · {m.place}{m.work_date ? ` · ${shortDate(m.work_date)}` : ''}</span>
                      </span>
                      <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">{qtyText(m.quantity)} <span className="text-[11px] font-normal text-fg-muted">{m.stage ? 'level' : m.item?.unit}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Box>

          {(b.recoveries?.length ?? 0) > 0 && (
            <Box title={`Material recovery · ${b.recoveries!.length}`}>
              <ul className="divide-y divide-line/60">
                {b.recoveries!.map((r) => (
                  <li key={r.id} className="flex min-h-11 items-center justify-between gap-3 px-1 py-2">
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold text-fg">{r.material.name}</span>
                      <span className="block text-[11px] text-fg-muted">{qtyText(r.excess_qty)} {r.material.unit} over the allowed × {inr(r.rate)}{r.period_to ? ` · up to ${shortDate(r.period_to)}` : ''}</span>
                    </span>
                    <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">− {inr(r.amount)}</span>
                  </li>
                ))}
              </ul>
            </Box>
          )}

          {b.note && <Box title="Note"><p className="whitespace-pre-wrap text-sm text-fg">{b.note}</p></Box>}
        </div>

        <div className="min-w-0 space-y-3">
          <Box title="Money">
            <dl className="grid grid-cols-3 gap-3">
              <Fact label="Net">{inr(b.totals.net)}</Fact>
              <Fact label={receivable ? 'Received' : 'Paid'}>{inr(b.paid)}</Fact>
              <Fact label="Due"><span className="font-bold">{inr(b.due)}</span></Fact>
            </dl>
          </Box>

          <Box title={`${receivable ? 'Money received' : 'Payments'} · ${b.payments.length}`}>
            {!b.payments.length ? <p className="text-xs text-fg-muted">None yet.</p> : (
              <ul className="divide-y divide-line/60">
                {b.payments.map((p) => (
                  <li key={p.id} className="space-y-1 py-2">
                    <p className="flex items-center justify-between gap-2 text-sm"><span className="font-semibold text-fg">{inr(p.amount)}</span><span className="text-[11px] text-fg-muted">{shortDate(p.paid_on)}</span></p>
                    <p className="text-[11px] text-fg-muted">{paymentKindLabel(p.kind, b.direction)} · {PAY_MODE_LABEL[p.mode] || p.mode}{p.reference ? ` · ${p.reference}` : ''}{p.created_by?.name ? ` · by ${p.created_by.name}` : ''}</p>
                    {p.note && <p className="whitespace-pre-wrap text-xs text-fg">{p.note}</p>}
                    {p.proof?.length > 0 && <PhotoGrid photos={p.proof} size="xs" />}
                  </li>
                ))}
              </ul>
            )}
          </Box>

          {receivable && (
            <Box title="Customer certification">
              {cert ? (
                <div className="space-y-2">
                  <p className="text-sm text-fg"><span className="font-semibold">{cert.person_name}</span>{cert.designation && <span className="text-fg-muted"> · {cert.designation}</span>}</p>
                  <p className="text-xs text-fg-muted">On {shortDate(cert.certified_on)} · certified <span className="font-semibold text-fg">{inr(cert.certified_amount)}</span></p>
                  {Math.abs(cert.certified_amount - b.totals.net) >= 0.005 && <p className={cx('text-xs font-semibold', red)}>Not the same as the bill net ({inr(b.totals.net)})</p>}
                  {cert.remark && <p className="whitespace-pre-wrap text-xs text-fg">{cert.remark}</p>}
                  <PhotoGrid photos={cert.proof} size="sm" empty="No signed copy" />
                </div>
              ) : <p className="text-xs text-fg-muted">{b.status === 'approved' ? 'Send the bill. Record it here when the customer certifies it.' : 'Not certified yet.'}</p>}
            </Box>
          )}

          <Box title="Approval">
            {b.approval && hasApproval ? <ApprovalNotes approval={b.approval} />
              : <p className="text-xs text-fg-muted">{b.status === 'draft' ? 'Draft. Send it for approval when ready.' : 'No approval round.'}</p>}
          </Box>
        </div>
      </div>

      {decide && words && (
        <ReasonDialog<BillDetail> words={words} field={decide === 'approve' ? 'note' : 'reason'} call={decideCall}
          onClose={() => setDecide(null)} onDone={(d) => { setDecide(null); setData(d); }} />
      )}
      {can.edit && <BillFormDrawer open={editing} bill={b} onClose={() => setEditing(false)} onDone={(d) => { setEditing(false); setData(d); }} />}
      {can.certify && <CertifyDrawer open={certifying} bill={b} onClose={() => setCertifying(false)} onDone={(d) => { setCertifying(false); setData(d); }} />}
      {can.pay && (
        <PaymentDrawer open={paying} contractId={b.contract.id} direction={b.direction} kind="bill" bill={{ id: b.id, number: b.number, due: b.due }} max={b.due}
          onClose={() => setPaying(false)} onDone={() => { setPaying(false); void refetch(); }} />
      )}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
