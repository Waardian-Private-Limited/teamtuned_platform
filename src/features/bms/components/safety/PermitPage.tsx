'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Ban, Check, CircleCheckBig, Minus, X, XCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime, formatDayTime } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { LevelStepper } from '@/features/quality-safety/components/CasePage';
import { areaCls, Field, PhotoGrid, PhotoPicker } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import type { PermitAnswer, PermitDetail } from '../../api/safety.api';
import { ApprovalNotes } from '../billing/MeasurementPage';
import { ReasonDialog, useStep, type ReasonWords } from '../billing/parts';
import { Box, Fact, StepDrawer } from '../pours/parts';
import { dropErrors, otherErrors } from '../ui';
import { PermitStatePill, uploadFile, windowText } from './parts';

/** Work done or stopped: how it ended (area safe, tools removed) and photos. */
function CloseDrawer({ open, p, onClose, onDone }: { open: boolean; p: PermitDetail; onClose: () => void; onDone: (d: PermitDetail) => void }) {
  const s = useStep<PermitDetail>(onDone, 'Permit closed');
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const { reset, setErrors } = s;
  React.useEffect(() => { if (open) { setNote(''); setPhotos([]); reset(); } }, [open, reset]);
  const e = s.errors;
  return (
    <StepDrawer open={open} title={`Close ${p.number}`} onClose={onClose} busy={s.busy} cta="Close permit" general={s.general || otherErrors(e, (k) => k === 'note' || k === 'photos')}
      onSubmit={() => void s.run(note.trim() ? {} : { note: 'Say how the work ended (area safe, tools removed)' }, () => api.closePermit(p.id, { note: note.trim(), photos: toPhotos(photos) }))}>
      <p className="text-xs text-fg-muted">{p.type_name} · {p.place || p.site.name}</p>
      <Field label="How the work ended" required error={e.note}>
        <textarea autoFocus rows={3} maxLength={1000} value={note} onChange={(x) => { setNote(x.target.value); setErrors((r) => dropErrors(r, 'note')); }} aria-label="How the work ended"
          placeholder="Work done, area safe, tools removed" className={areaCls(e.note)} />
      </Field>
      <Field label="Photos" error={e.photos}>
        <PhotoPicker value={photos} max={6} upload={uploadFile} error={e.photos} ariaLabel="Add closing photo" onChange={setPhotos} />
      </Field>
    </StepDrawer>
  );
}

const ANSWER_TEXT = { ok: 'OK', not_ok: 'Not OK', na: 'Not needed' } as const;

/** The checklist as answered when the permit was asked for. */
function AnswersList({ p }: { p: PermitDetail }) {
  const items = p.checklist?.items || [];
  const by = new Map<string, PermitAnswer>(p.answers.map((a) => [a.item_id, a]));
  if (!items.length) return <p className="text-xs text-fg-muted">No checklist for this permit.</p>;
  return (
    <ol className="divide-y divide-line/60">
      {items.map((it) => {
        const a = by.get(it.id);
        const ans = a?.answer || null;
        return (
          <li key={it.id} className="space-y-1.5 py-2.5">
            <div className="flex items-start justify-between gap-3">
              <p className="text-sm text-fg">{it.text}</p>
              <span className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold',
                ans === 'ok' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
                ans === 'not_ok' && 'border-[var(--tt-danger)]/40 bg-[var(--tt-danger-soft)] text-[var(--tt-danger)]',
                (ans === 'na' || !ans) && 'border-line bg-bg-subtle text-fg-muted')}>
                {ans === 'ok' ? <Check className="h-3 w-3" /> : ans === 'not_ok' ? <X className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
                {ans ? ANSWER_TEXT[ans] : 'No answer'}
              </span>
            </div>
            {(a?.value !== null && a?.value !== undefined) && <p className="text-xs text-fg-muted">Value: <span className="font-semibold text-fg">{a.value}{it.unit ? ` ${it.unit}` : ''}</span></p>}
            {a?.text && <p className="text-xs text-fg-muted">Answer: <span className="text-fg">{a.text}</span></p>}
            {a?.remark && <p className="text-xs text-fg-muted">Remark: <span className="text-fg">{a.remark}</span></p>}
            {a?.photos && a.photos.length > 0 && <PhotoGrid photos={a.photos} size="sm" />}
          </li>
        );
      })}
    </ol>
  );
}

type Act = 'approve' | 'reject' | 'cancel';
const WORDS: Record<Act, (n: string) => ReasonWords> = {
  approve: (n) => ({ title: `Approve ${n}?`, body: 'The work may start at the start time.', label: 'Note', cta: 'Approve', ok: 'Approved' }),
  reject: (n) => ({ title: `Reject ${n}?`, body: 'The work may not start. This cannot be undone.', label: 'Why', cta: 'Reject', ok: 'Rejected', need: 'Say why it is not given', danger: true }),
  cancel: (n) => ({ title: `Cancel ${n}?`, body: 'It stops waiting for approval.', label: 'Why', cta: 'Cancel permit', ok: 'Cancelled', danger: true }),
};

/** One permit to work: what, where, when, the checklist answers and photos, the approval, and how it was closed. */
export function PermitPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: p, loading, error, setData } = useAsync(() => api.permit(id), [id]);
  const [act, setAct] = React.useState<Act | null>(null);
  const [closing, setClosing] = React.useState(false);

  if (loading && !p) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !p) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Permit not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const can = p.can;
  const hasApproval = Boolean(p.approval && p.approval.steps.length);
  const call = (text: string) => (act === 'approve' ? api.approvePermit(p.id, text) : act === 'reject' ? api.rejectPermit(p.id, text) : api.cancelPermit(p.id, text));

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={`${base}/safety/permits`} aria-label="Back to permits" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{p.number}</h1>
                <PermitStatePill state={p.state} />
              </div>
              <p className="text-sm font-semibold text-fg">{p.type_name}</p>
              <p className="whitespace-pre-wrap text-sm text-fg">{p.work}</p>
              <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{p.place || 'Whole site'}</span><span className="text-fg-muted"> · {p.site.name}</span></p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {can.approve && <Btn icon={Check} onClick={() => setAct('approve')} className="h-10 px-4">Approve</Btn>}
            {can.reject && <Btn variant="secondary" icon={XCircle} onClick={() => setAct('reject')} className="h-10">Reject</Btn>}
            {can.close && <Btn icon={CircleCheckBig} onClick={() => setClosing(true)} className="h-10 px-4">Close permit</Btn>}
            {can.cancel && <Btn variant="secondary" icon={Ban} onClick={() => setAct('cancel')} className="h-10">Cancel</Btn>}
          </div>
        </div>
        {hasApproval && <div className="border-t border-line pt-3"><LevelStepper approval={p.approval!} /></div>}
        {p.state === 'expired' && <p className="border-t border-line pt-3 text-xs font-medium text-[var(--tt-danger)]">The time is over and it is not closed. Close it once the area is safe.</p>}
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <div className="col-span-2 sm:col-span-3"><Fact label="Time">{windowText(p.valid_from, p.valid_to, (iso) => formatDayTime(iso))}</Fact></div>
              <Fact label="Workers">{p.workers}</Fact>
              <Fact label="Contractor">{p.party?.name || 'Own team'}</Fact>
              <Fact label="Asked by">{p.requested_by.name || '—'}</Fact>
              {p.created_at && <Fact label="Asked on">{formatDateTime(p.created_at)}</Fact>}
              {p.approved_at && <Fact label="Approved">{formatDateTime(p.approved_at)}</Fact>}
            </dl>
          </Box>

          <Box title={p.checklist ? `Checklist · ${p.checklist.name}` : 'Checklist'}>
            <AnswersList p={p} />
          </Box>

          <Box title={p.photos.length ? `Photos · ${p.photos.length}` : 'Photos'}>
            <PhotoGrid photos={p.photos} />
          </Box>

          {(p.closed_at || p.close_note) && (
            <Box title="Closed">
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
                <Fact label="Closed by">{p.closed_by?.name || '—'}</Fact>
                <Fact label="Closed on">{p.closed_at ? formatDateTime(p.closed_at) : '—'}</Fact>
                {p.close_note && <div className="col-span-2"><Fact label="How the work ended"><span className="whitespace-pre-wrap">{p.close_note}</span></Fact></div>}
              </dl>
              {p.close_photos.length > 0 && <div className="mt-3"><PhotoGrid photos={p.close_photos} /></div>}
            </Box>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <Box title="Approval">
            {p.approval && hasApproval ? <ApprovalNotes approval={p.approval} />
              : <p className="text-xs text-fg-muted">{p.state === 'requested' ? 'Waiting for the Safety managers.' : p.state === 'cancelled' ? 'Cancelled before a decision.' : 'No approval round.'}</p>}
          </Box>
        </div>
      </div>

      {act && (
        <ReasonDialog<PermitDetail> words={WORDS[act](p.number)} field={act === 'approve' ? 'note' : 'reason'} call={call}
          onClose={() => setAct(null)} onDone={(d) => { setAct(null); setData(d); }} />
      )}
      {can.close && <CloseDrawer open={closing} p={p} onClose={() => setClosing(false)} onDone={(d) => { setClosing(false); setData(d); }} />}
    </div>
  );
}
