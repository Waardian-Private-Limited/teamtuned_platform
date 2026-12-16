'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Ban } from 'lucide-react';
import { formatDateTime } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/materials.api';
import type { EntryDetail } from '../../api/materials.api';
import { inr } from '../../constants/commercial.constants';
import { ReasonDialog } from '../billing/parts';
import { Box, Fact } from '../pours/parts';
import { partyText, signedQty, TxnKindTag } from './parts';

/** One store entry: what, how much, who, where, the challan, photos and certificates; Void when allowed. */
export function EntryPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: t, loading, error, setData } = useAsync(() => api.txn(id), [id]);
  const [voiding, setVoiding] = React.useState(false);

  if (loading && !t) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-60 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !t) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Entry not available" description={error || 'It may not be one you can see.'} />
      </div>
    );
  }

  const isVoid = t.status === 'void';
  const transfer = t.kind === 'transfer_out' || t.kind === 'transfer_in';
  const back = `${base}/store?site=${t.site.id}&view=register`;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:flex-row sm:items-start sm:justify-between sm:p-4">
        <div className="flex min-w-0 items-start gap-2">
          <Link href={back} aria-label="Back to the store" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className={`text-base font-bold tracking-tight text-fg sm:text-lg ${isVoid ? 'line-through' : ''}`}>{t.number}</h1>
              <TxnKindTag kind={t.kind} void={isVoid} />
              {isVoid && <span className="text-[11px] font-semibold text-fg-muted">Void</span>}
            </div>
            <p className="text-sm text-fg"><span className="font-semibold">{t.material.name}</span> · <span className="font-semibold tabular-nums">{signedQty(t)}</span></p>
            <p className="text-[11px] text-fg-muted sm:text-xs">{t.site.name} · {shortDate(t.txn_date)}{t.created_by?.name ? ` · by ${t.created_by.name}` : ''}{t.created_at ? ` · ${formatDateTime(t.created_at)}` : ''}</p>
          </div>
        </div>
        {t.can.void && <Btn variant="secondary" icon={Ban} onClick={() => setVoiding(true)} className="h-10">Void</Btn>}
        {!isVoid && t.kind === 'transfer_in' && t.other_site && <p className="text-[11px] text-fg-muted sm:max-w-[14rem] sm:text-right">A wrong transfer is voided at {t.other_site.name}.</p>}
      </header>

      {isVoid && t.void_reason && <Box title="Why void"><p className="whitespace-pre-wrap text-sm text-fg">{t.void_reason}</p></Box>}

      <Box title="Details">
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Fact label={transfer ? 'Site' : t.kind === 'inward' ? (t.free_issue ? 'Client' : 'Supplier') : 'Contractor'}>{partyText(t)}</Fact>
          {t.place && <Fact label="Where used">{t.place}</Fact>}
          {t.challan_no && <Fact label="Challan">{t.challan_no}</Fact>}
          {t.vehicle_no && <Fact label="Vehicle">{t.vehicle_no}</Fact>}
          {t.rate !== null && t.rate !== undefined && <Fact label={`Rate per ${t.material.unit}`}>{inr(t.rate)}</Fact>}
          {t.note && <Fact label="Note"><span className="whitespace-pre-wrap">{t.note}</span></Fact>}
        </dl>
      </Box>

      {(t.photos.length > 0 || t.kind === 'inward') && <Box title="Photos"><PhotoGrid photos={t.photos} size="sm" empty="No photo" /></Box>}
      {(t.certificates.length > 0 || t.kind === 'inward') && <Box title="Test certificates"><PhotoGrid photos={t.certificates} size="sm" empty="No certificate" /></Box>}

      {voiding && (
        <ReasonDialog<EntryDetail>
          words={{
            title: `Void ${t.number}?`,
            body: transfer ? 'Both sides of the transfer are voided. Stock goes back as it was. This cannot be undone.' : 'Stock goes back as it was. This cannot be undone.',
            label: 'Why', cta: 'Void entry', ok: 'Entry voided', need: 'Say why', danger: true,
          }}
          call={(reason) => api.voidTxn(t.id, reason)} onClose={() => setVoiding(false)} onDone={(d) => { setVoiding(false); setData(d); }} />
      )}
    </div>
  );
}
