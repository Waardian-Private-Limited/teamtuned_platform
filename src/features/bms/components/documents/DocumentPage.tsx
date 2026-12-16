'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, FilePlus2, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { date } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import type { RegisterDocumentDetail } from '../../api/safety.api';
import { DOC_GROUP_LABEL, DOC_RESULT_LABEL } from '../../constants/safety.constants';
import { ReasonDialog } from '../billing/parts';
import { Box, Fact } from '../pours/parts';
import { DocStatePill } from '../safety/parts';
import { AddDocumentDrawer } from './AddDocumentDrawer';

/** One register document: what it is, where it belongs, its dates and result, its files; a new revision or remove. */
export function DocumentPage({ id }: { id: number }) {
  const base = useQsBase();
  const router = useRouter();
  const { data: d, loading, error, setData } = useAsync(() => api.document(id), [id]);
  const [removing, setRemoving] = React.useState(false);
  const [revising, setRevising] = React.useState(false);

  if (loading && !d) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !d) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Document not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const manage = d.can.manage;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4 lg:flex-row lg:items-start lg:justify-between">
        <div className="flex min-w-0 items-start gap-2">
          <Link href={`${base}/documents`} aria-label="Back to documents" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{d.title}</h1>
              <DocStatePill state={d.state} />
            </div>
            <p className="text-sm font-semibold text-fg">{d.type_name} <span className="font-normal text-fg-muted">· {DOC_GROUP_LABEL[d.group]}</span></p>
            <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{d.site?.name || 'Whole company'}</span>{d.site_id > 0 && <span className="text-fg-muted"> · {d.place}</span>}</p>
          </div>
        </div>
        {manage && (
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            <Btn icon={FilePlus2} onClick={() => setRevising(true)} className="h-10 px-4">New revision</Btn>
            <Btn variant="secondary" icon={Trash2} onClick={() => setRemoving(true)} className="h-10">Remove</Btn>
          </div>
        )}
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact label="Number">{d.number || '—'}</Fact>
              <Fact label="Revision">{d.revision || '—'}</Fact>
              {d.result !== 'na' && <Fact label="Result"><span className={cx('font-semibold', d.result === 'fail' && 'text-[var(--tt-danger)]')}>{DOC_RESULT_LABEL[d.result]}</span></Fact>}
              <Fact label="Issued on">{d.issued_on ? date(d.issued_on) : '—'}</Fact>
              <Fact label="Valid until"><span className={cx((d.state === 'expired' || d.state === 'expiring') && 'font-semibold', d.state === 'expired' && 'text-[var(--tt-danger)]')}>{d.valid_to ? date(d.valid_to) : 'No end'}</span></Fact>
              {d.party && <Fact label="Company">{d.party.name}</Fact>}
              {d.material && <Fact label="Material">{d.material.name}</Fact>}
              {d.equipment && <Fact label="Equipment">{d.equipment}</Fact>}
              <Fact label="Added by">{d.created_by?.name || '—'}</Fact>
              {d.created_at && <Fact label="Added on">{formatDateTime(d.created_at)}</Fact>}
              {d.supersedes && (
                <Fact label="Replaces">
                  <Link href={`${base}/documents/${d.supersedes.id}`} className="font-semibold underline underline-offset-2">{d.supersedes.title}{d.supersedes.revision ? ` (${d.supersedes.revision})` : ''}</Link>
                </Fact>
              )}
              {d.note && <div className="col-span-2 sm:col-span-3"><Fact label="Note"><span className="whitespace-pre-wrap">{d.note}</span></Fact></div>}
              {d.status === 'removed' && d.remove_reason && <div className="col-span-2 sm:col-span-3"><Fact label="Why removed"><span className="whitespace-pre-wrap">{d.remove_reason}</span></Fact></div>}
            </dl>
          </Box>
          <Box title={d.files.length ? `Files · ${d.files.length}` : 'Files'}>
            <PhotoGrid photos={d.files} empty="No files" />
          </Box>
        </div>
        <div className="min-w-0 space-y-3">
          <Box title="Reminders">
            <p className="text-xs text-fg-muted">
              {d.valid_to ? 'A notice goes to who added it and the document keepers before it ends (by the type’s reminder days) and once it has ended.' : 'This document has no end date: no reminders.'}
            </p>
          </Box>
        </div>
      </div>

      {removing && (
        <ReasonDialog<RegisterDocumentDetail> words={{ title: `Remove ${d.title}?`, body: 'It stays in the register as removed. Stages that need it stop counting it.', label: 'Why', cta: 'Remove', ok: 'Removed', need: 'Say why', danger: true }}
          call={(text) => api.removeDocument(d.id, text)} onClose={() => setRemoving(false)} onDone={(x) => { setRemoving(false); setData(x); }} />
      )}
      {manage && (
        <AddDocumentDrawer open={revising} replaces={d} onClose={() => setRevising(false)}
          onDone={(x) => { setRevising(false); showSuccess('New revision added'); router.push(`${base}/documents/${x.id}`); }} />
      )}
    </div>
  );
}
