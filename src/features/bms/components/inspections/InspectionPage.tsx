'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Check, ClipboardCheck, FileSignature, MessageSquare, RotateCcw, Undo2, UserRoundCog, XCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { LevelStepper, MoreMenu, type MenuItem } from '@/features/quality-safety/components/CasePage';
import { PhotoGrid, SectionTitle, StatusPill } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { useStepPlace } from '@/features/quality-safety/hooks/useStepPlace';
import type { QsStatus } from '@/features/quality-safety/types/qs.types';
import * as api from '../../api/inspections.api';
import type { InspectionDetail } from '../../api/inspections.api';
import { ANYONE, SIGNER_TAGS } from '../../constants/inspections.constants';
import { InspectionStatusPill, ResultText } from '../ui';
import { AnswersView } from './AnswersView';
import { InspectForm } from './InspectForm';
import { InspectionDialog, type InspectionAction } from './InspectionDialogs';
import { InspectionTimeline } from './InspectionTimeline';
import { SignoffDrawer } from './SignoffDrawer';

function Box({ title, right, children, className }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-xl border border-line bg-surface p-3.5 sm:p-4', className)}>
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </section>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-fg">{children}</dd>
    </div>
  );
}

/** Who signed, when, and the proof; or what is still needed. */
function SignoffBox({ ins, onRecord }: { ins: InspectionDetail; onRecord: () => void }) {
  const s = ins.signoff;
  const who = SIGNER_TAGS.filter((t) => ins.stage.signoff_tags.includes(t.value)).map((t) => t.label).join(', ');
  return (
    <Box title="Client sign-off" right={<span className="text-[11px] text-fg-muted">{ins.stage.signoff === 'required' ? 'Required' : 'Optional'}{who ? ` · ${who}` : ''}</span>}>
      {s ? (
        <div className="space-y-2">
          <p className="text-sm text-fg"><span className="font-semibold">{s.person_name}</span>{s.designation && <span className="text-fg-muted"> · {s.designation}</span>}<span className="text-fg-muted"> for </span><span className="font-semibold">{s.party_name}</span></p>
          <p className="text-[11px] text-fg-muted">Signed {formatDateTime(s.signed_at)} · recorded by {s.recorded_by.name || '—'} on {formatDateTime(s.recorded_at)}</p>
          {s.remark && <p className="whitespace-pre-wrap text-xs text-fg">{s.remark}</p>}
          <PhotoGrid photos={s.proof} size="sm" empty="No proof" />
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-fg-muted">{ins.status === 'signoff' ? 'Our approvals are done. It waits for the client sign-off.' : 'Not signed yet.'}</p>
          {ins.can.signoff && <Btn icon={FileSignature} onClick={onRecord}>Record sign-off</Btn>}
        </div>
      )}
    </Box>
  );
}

/** Who acted on the latest approval round, with their notes. */
function ApprovalNotes({ ins }: { ins: InspectionDetail }) {
  const acted = (ins.approval?.steps || []).flatMap((s) => s.approvers.filter((a) => a.acted_at).map((a) => ({ ...a, level: s.name })));
  if (!acted.length) return <p className="text-xs text-fg-muted">No one has acted on this round yet.</p>;
  return (
    <ul className="space-y-2">
      {acted.map((a, i) => (
        <li key={`${i}-${a.name}`} className="text-xs">
          <p className="text-fg"><span className="font-semibold">{a.name || 'Someone'}</span><span className="text-fg-muted"> · {a.level} · {a.status.replace(/_/g, ' ')}</span></p>
          <p className="text-[11px] text-fg-muted">{formatDateTime(a.acted_at)}</p>
          {a.note && <p className="mt-0.5 whitespace-pre-wrap text-fg">{a.note}</p>}
        </li>
      ))}
    </ul>
  );
}

const CASE_STATUSES: QsStatus[] = ['open', 'responded', 'closed', 'cancelled'];

const toStep = () => document.getElementById('ins-step')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/**
 * One inspection: where and what, its approval levels, the latest answers (earlier rounds a tap away), NCRs it raised,
 * the client sign-off and the timeline. The inspector fills the checklist right here; approvers approve, send back or
 * reject; anyone on it comments.
 */
export function InspectionPage({ id }: { id: number }) {
  const base = useQsBase();
  const router = useRouter();
  const { data: ins, loading, error, setData } = useAsync(() => api.get(id), [id]);
  const [action, setAction] = React.useState<InspectionAction | null>(null);
  const [signing, setSigning] = React.useState(false);
  const can = ins?.can;
  const place = useStepPlace({ active: Boolean(can?.inspect || can?.approve), required: Boolean(can?.inspect && ins?.checklist?.gps === 'required') });

  const done = (out: InspectionDetail) => {
    setAction(null); setSigning(false);
    if (out.id !== id) router.push(`${base}/inspections/${out.id}`);
    else setData(out);
  };

  if (loading && !ins) {
    return (
      <div className="space-y-3">
        <div className="h-28 animate-pulse rounded-xl bg-bg-subtle" />
        <div className="grid gap-3 lg:grid-cols-3"><div className="h-80 animate-pulse rounded-xl bg-bg-subtle lg:col-span-2" /><div className="h-80 animate-pulse rounded-xl bg-bg-subtle" /></div>
      </div>
    );
  }
  if (error || !ins || !can) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Inspection not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const more: MenuItem[] = [
    ...(can.comment ? [{ label: 'Comment', icon: MessageSquare, onClick: () => setAction('comment') }] : []),
    ...(can.reassign ? [{ label: 'Change inspector', icon: UserRoundCog, onClick: () => setAction('reassign') }] : []),
    ...(can.reinspect ? [{ label: 'Raise again', icon: RotateCcw, onClick: () => setAction('reinspect') }] : []),
    ...(can.cancel ? [{ label: 'Cancel inspection', icon: XCircle, onClick: () => setAction('cancel'), danger: true }] : []),
  ];
  const showSignoff = ins.stage.signoff !== 'none' || Boolean(ins.signoff);

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={`${base}/inspections`} aria-label="Back to inspections" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{ins.number}</h1>
                <InspectionStatusPill status={ins.status} />
                <ResultText result={ins.result} />
              </div>
              <p className="text-sm font-semibold text-fg">{ins.stage.name}<span className="font-normal text-fg-muted"> · {ins.workflow.name}</span></p>
              <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{ins.site.name}</span><span className="text-fg-muted"> · {ins.place.label || '—'}</span></p>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-fg-muted sm:text-xs">
                <span>Contractor <span className="font-semibold text-fg">{ins.party?.name || '—'}</span></span>
                <span>Inspector <span className="font-semibold text-fg">{ins.assigned_to?.name || ANYONE}</span></span>
                <span>Raised by <span className="font-semibold text-fg">{ins.raised_by.name}</span></span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {can.inspect && <Btn icon={ClipboardCheck} onClick={toStep} className="h-10 px-4">Inspect</Btn>}
            {can.approve && <Btn icon={Check} onClick={() => setAction('approve')} className="h-10 px-4">Approve</Btn>}
            {can.send_back && <Btn variant="secondary" icon={Undo2} onClick={() => setAction('send_back')} className="h-10">Send back</Btn>}
            {can.reject && <Btn variant="secondary" icon={XCircle} onClick={() => setAction('reject')} className="h-10">Reject</Btn>}
            {can.signoff && !ins.signoff && <Btn variant={ins.status === 'signoff' ? 'primary' : 'secondary'} icon={FileSignature} onClick={() => setSigning(true)} className="h-10">Record sign-off</Btn>}
            {can.reinspect && <Btn icon={RotateCcw} onClick={() => setAction('reinspect')} className="h-10">Raise again</Btn>}
            <MoreMenu items={more} />
          </div>
        </div>
        {ins.approval && ins.approval.steps.length > 0 && <div className="border-t border-line pt-3"><LevelStepper approval={ins.approval} /></div>}
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {ins.status === 'cancelled' && ins.cancel_reason && <Box title="Cancelled"><p className="whitespace-pre-wrap text-sm text-fg">{ins.cancel_reason}</p></Box>}
          {can.inspect && (ins.checklist ? <InspectForm key={ins.round} ins={ins} place={place} onDone={done} />
            : <p className="text-sm text-[var(--tt-danger)]">The checklist of this inspection could not be loaded.</p>)}

          {ins.rounds.length > 0 && (
            <Box title={ins.rounds.length > 1 ? `Answers · ${ins.rounds.length} rounds` : 'Answers'}>
              <AnswersView ins={ins} base={base} />
            </Box>
          )}

          {ins.cases.length > 0 && (
            <Box title={ins.part === 'safety' ? 'Safety observations raised' : 'NCRs raised'}>
              <ul className="divide-y divide-line/60">
                {ins.cases.map((c) => {
                  const item = ins.checklist?.items.find((it) => it.id === c.item_id);
                  return (
                    <li key={c.id}>
                      <Link href={`${base}/case/${c.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-bg-subtle">
                        <span className="min-w-0">
                          <span className="block text-sm font-semibold text-fg">{c.number}</span>
                          {item && <span className="block truncate text-[11px] text-fg-muted">{item.text}</span>}
                        </span>
                        {CASE_STATUSES.includes(c.status as QsStatus) ? <StatusPill status={c.status as QsStatus} /> : <span className="text-[11px] text-fg-muted">{c.status}</span>}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Box>
          )}

          {showSignoff && <SignoffBox ins={ins} onRecord={() => setSigning(true)} />}

          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact label="Checklist">{ins.checklist ? `${ins.checklist.name} · v${ins.checklist.version}` : '—'}</Fact>
              <Fact label="Raised">{formatDateTime(ins.created_at)}</Fact>
              <Fact label="Ready for checking">{ins.requested_for ? formatDateTime(ins.requested_for) : '—'}</Fact>
              {ins.submitted_at && <Fact label="Inspected">{formatDateTime(ins.submitted_at)}</Fact>}
              {ins.approved_at && <Fact label="Approved">{formatDateTime(ins.approved_at)}</Fact>}
              {ins.sent_back_count > 0 && <Fact label="Sent back">{ins.sent_back_count} time{ins.sent_back_count === 1 ? '' : 's'}</Fact>}
              {ins.reinspection_of && <Fact label="Raised again after"><Link href={`${base}/inspections/${ins.reinspection_of}`} className="font-semibold underline underline-offset-2">the rejected one</Link></Fact>}
              {(ins.stage.hold_point || ins.stage.wait_ncrs) && <Fact label="Hold point">{[ins.stage.hold_point && 'Later stages wait for this approval', ins.stage.wait_ncrs && 'and for its NCRs to be closed'].filter(Boolean).join(' ')}</Fact>}
              {ins.note && <div className="col-span-2 sm:col-span-3"><Fact label="Note"><span className="whitespace-pre-wrap">{ins.note}</span></Fact></div>}
            </dl>
          </Box>
        </div>

        <div className="min-w-0 space-y-3">
          {ins.approval && ins.approval.steps.length > 0 && <Box title="Approval"><ApprovalNotes ins={ins} /></Box>}
          <Box title="Timeline" right={can.comment ? <Btn size="sm" variant="ghost" icon={MessageSquare} onClick={() => setAction('comment')}>Comment</Btn> : undefined} className="h-fit">
            <InspectionTimeline events={ins.events} />
          </Box>
        </div>
      </div>

      <InspectionDialog action={action} ins={ins} place={place} onClose={() => setAction(null)} onDone={done} />
      {can.signoff && <SignoffDrawer open={signing} ins={ins} place={place} onClose={() => setSigning(false)} onDone={done} />}
    </div>
  );
}
