'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, CalendarClock, Check, CheckCheck, Download, MessageSquare, MoreHorizontal, Pencil, Send, ShieldX, Undo2, UserRoundCog, XCircle } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { FormRenderer } from '@/features/data-collection/components/renderer/FormRenderer';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../api/qs.api';
import { DEBIT_KINDS, OPEN_ASSIGNEE, KIND, KIND_LONG, SOURCE_LABEL, STATUS_LABEL } from '../constants/qs.constants';
import { useLocationNames } from '../hooks/useLocationNames';
import { useQsBase } from '../hooks/useQsBase';
import { useQsSettings } from '../hooks/useQsSettings';
import { useStepPlace } from '../hooks/useStepPlace';
import type { QsApproval, QsApprovalStep, QsApprovalStepState, QsCaseDetail } from '../types/qs.types';
import { date, fieldLabel, fieldOn, hasLaterLevel, locationLabel, money, saveBlob } from '../utils/qs.utils';
import { CaseActionDialog, type CaseAction } from './CaseDialogs';
import { CaseCompare } from './CaseCompare';
import { Decide, FixClose, SubmitWork, type WorkPrefill } from './CaseSteps';
import { IssueBanner } from './IssueBanner';
import { AskMoreTime, MoreTimeCard } from './MoreTime';
import { CaseNotes, latestSendBack, SentBackCard } from './CaseNotes';
import { CaseTimeline } from './CaseTimeline';
import { WhereCard } from './CaseWhere';
import { DEBIT_STATUS, DebitList, DecideDebitLater } from './DebitEditor';
import { ClientMark, LateBadge, PriorityPill, SectionTitle, StatusPill } from './parts';
import { RaiseDrawer } from './RaiseDrawer';

function Item({ label, children, wide }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={cx('min-w-0', wide && 'col-span-2 sm:col-span-3')}>
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-fg">{children}</dd>
    </div>
  );
}

function Box({ title, right, children, className }: { title: string; right?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cx('rounded-xl border border-line bg-surface p-3.5 sm:p-4', className)}>
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </section>
  );
}

const STEP_LABEL: Record<QsApprovalStepState, string> = { approved: 'Approved', rejected: 'Sent back', current: 'Waiting now', skipped: 'Skipped', waiting: 'Later' };
const ROUND_LABEL: Record<QsApproval['status'], string> = { pending: 'In progress', approved: 'Approved', rejected: 'Sent back', sent_back: 'Sent back', withdrawn: 'Withdrawn' };

/** Who acted (approved levels) or is asked (the current level). */
const stepPeople = (s: QsApprovalStep) => {
  const acted = s.approvers.filter((a) => a.acted_at && a.status !== 'pending');
  const list = s.state === 'approved' || s.state === 'rejected' ? acted : s.state === 'current' ? s.approvers.filter((a) => !a.acted_at || a.status === 'pending') : [];
  return list.map((a) => a.name).filter(Boolean).join(', ');
};

/** The approval levels of the latest round in a row: done, waiting now, later, skipped. Scrolls sideways on a phone. */
export function LevelStepper({ approval }: { approval: QsApproval }) {
  if (!approval.steps.length) return null;
  return (
    <ol aria-label="Approval levels" className="flex items-start gap-0 overflow-x-auto pb-1 tt-scroll-hidden">
      {approval.steps.map((s, i) => {
        const who = stepPeople(s);
        return (
          <li key={`${i}-${s.name}`} className={cx('flex min-w-[8.5rem] max-w-[13rem] flex-1 items-start gap-2', s.state === 'skipped' && 'opacity-50')}>
            <div className="flex flex-1 flex-col">
              <div className="flex items-center">
                <span className={cx('flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold',
                  s.state === 'approved' ? 'border-fg bg-fg text-[var(--tt-on-primary)]'
                    : s.state === 'rejected' ? 'border-[var(--tt-danger)] text-[var(--tt-danger)]'
                      : s.state === 'current' ? 'border-2 border-fg text-fg' : s.state === 'skipped' ? 'border-dashed border-line text-fg-muted' : 'border-line text-fg-muted')}>
                  {s.state === 'approved' ? <Check className="h-3 w-3" /> : s.state === 'rejected' ? <Undo2 className="h-3 w-3" /> : i + 1}
                </span>
                {i < approval.steps.length - 1 && <span className={cx('mx-1.5 h-px flex-1', s.state === 'approved' ? 'bg-fg' : 'bg-line')} />}
              </div>
              <p className="mt-1 truncate pr-2 text-xs font-semibold text-fg" title={s.name}>{s.name}</p>
              <p className={cx('truncate pr-2 text-[11px]', s.state === 'current' ? 'font-semibold text-fg' : s.state === 'rejected' ? 'text-[var(--tt-danger)]' : 'text-fg-muted')} title={who || undefined}>
                {STEP_LABEL[s.state] || s.state}{who ? ` · ${who}` : ''}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Every approver's note and time on the latest round. */
function ApprovalNotes({ approval }: { approval: QsApproval }) {
  const acted = approval.steps.flatMap((s) => s.approvers.filter((a) => a.acted_at).map((a) => ({ ...a, level: s.name })));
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

export type MenuItem = { label: string; icon: React.ComponentType<{ className?: string }>; onClick: () => void; danger?: boolean };

export function MoreMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = React.useState(false);
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    if (!open) return undefined;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', h);
    document.addEventListener('keydown', k);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, [open]);
  if (!items.length) return null;
  return (
    <div ref={ref} className="relative">
      <Btn variant="secondary" icon={MoreHorizontal} aria-haspopup="menu" aria-expanded={open} aria-label="More actions" onClick={() => setOpen(!open)}><span className="hidden sm:inline">More</span></Btn>
      {open && (
        <div role="menu" className="absolute right-0 z-40 mt-1 w-52 overflow-hidden rounded-lg border border-line bg-surface py-1 shadow-lg">
          {items.map((it) => (
            <button key={it.label} type="button" role="menuitem" onClick={() => { setOpen(false); it.onClick(); }}
              className={cx('flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-bg-subtle', it.danger ? 'text-[var(--tt-danger)]' : 'text-fg')}>
              <it.icon className="h-3.5 w-3.5" />{it.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** What this person does on the record: fix it, decide on the work, or read (and edit, when they may). */
// direct: only Fix & close (a site approver whose level is not asked yet, or a Q&S manager).
type Role = 'fix' | 'approve' | 'direct' | 'read';
const roleOf = (c: QsCaseDetail | null): Role => (!c ? 'read' : c.can.respond ? 'fix' : c.can.close || c.can.send_back ? 'approve' : c.can.fix_close ? 'direct' : 'read');

const toStep = () => document.getElementById('qs-step')?.scrollIntoView({ behavior: 'smooth', block: 'start' });

/**
 * One record, laid out for the person looking at it. The person fixing it sees the issue (read only) and "Submit work";
 * an approver sees the issue next to each round's work and approves or sends back; everyone else reads it (and edits it
 * when they may). The full timeline sits alongside.
 */
export function CasePage({ id }: { id: number }) {
  const base = useQsBase();
  const router = useRouter();
  const { data: c, loading, error, setData } = useAsync(() => api.get(id), [id]);
  const [action, setAction] = React.useState<CaseAction | null>(null);
  const [editing, setEditing] = React.useState(false);
  const [downloading, setDownloading] = React.useState(false);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  // The work taken back ("Take back my work"): Submit work opens filled with it.
  const [prefill, setPrefill] = React.useState<WorkPrefill | null>(null);
  // "Edit my work": the sender corrects the work they sent, in place, while it waits for approval.
  const [editingWork, setEditingWork] = React.useState(false);
  // "Can't do it now": the request form takes the place of Submit work.
  const [asking, setAsking] = React.useState(false);
  const names = useLocationNames(c ? [c.site.id] : []);
  const settings = useQsSettings();
  // The form comes with the record; the shared settings are the fallback (older servers).
  const form = c?.form ?? (c ? settings.data?.forms[c.kind] ?? null : null);
  const role = roleOf(c);
  // One place for the page's steps, asked as the page opens for someone with a step to take.
  const place = useStepPlace({ active: role !== 'read' || Boolean(c?.can.withdraw || c?.can.decide_time), required: (role === 'fix' || (role === 'direct' && c?.status === 'open')) && form?.gps === 'required' });

  const done = (out: QsCaseDetail) => { setData(out); setAction(null); setEditing(false); setEditingWork(false); setAsking(false); setPrefill(null); };
  const editWork = () => { setEditingWork(true); setTimeout(toStep, 150); };
  // The person who sent the work takes it back (a wrong photo, missing words) before any level approves it: the record
  // reopens for them and Submit work opens filled with what they sent (the same uploads are sent again).
  const takeBack = () => {
    if (!c) return;
    const before: WorkPrefill = { text: c.response_text || '', photos: c.response_photos || [], material: c.material_cost, worker: c.worker_cost };
    setConfirm({
      title: 'Take back your work?',
      body: 'The approval stops and the record opens again for you. Your words and photos come back in the Submit work form: change what was wrong, then submit again.',
      cta: 'Take back my work',
      run: async () => {
        try {
          const { place: at } = await place.take();
          const out = await api.withdraw(c.id, at);
          setData(out);
          setPrefill(before);
          showSuccess('Work taken back. Change it and submit again');
          setTimeout(toStep, 150);
        } catch (e) { showError(messageOf(e)); }
      },
    });
  };
  const download = async () => {
    if (!c) return;
    setDownloading(true);
    try { saveBlob(await api.pdf(c.id), `${c.number}.pdf`); } catch (e) { showError(messageOf(e)); } finally { setDownloading(false); }
  };

  if (loading && !c) {
    return (
      <div className="space-y-3">
        <div className="h-24 animate-pulse rounded-xl bg-bg-subtle" />
        <div className="grid gap-3 lg:grid-cols-3"><div className="h-80 animate-pulse rounded-xl bg-bg-subtle lg:col-span-2" /><div className="h-80 animate-pulse rounded-xl bg-bg-subtle" /></div>
      </div>
    );
  }
  if (error || !c) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Record not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const label = KIND[c.kind];
  const towers = names[c.site.id] || {};
  // The kind's form names the fields and says which show; a value a record has from before a field was turned off still shows.
  const L = (k: Parameters<typeof fieldLabel>[1]) => fieldLabel(form, k);
  const cost = fieldOn(form, 'costs', c.total_cost || c.material_cost || c.worker_cost || null);
  // Everyone it is assigned to, lead first (older answers may carry only the lead).
  const assignees = c.assignees?.length ? c.assignees : c.assigned_to ? [c.assigned_to] : [];
  const fixing = assignees.length ? assignees.map((a) => a.name).join(', ') : OPEN_ASSIGNEE;
  const showSource = fieldOn(form, 'source', c.source === 'client' ? c.source : null);
  // The person who entered it, named apart from "Raised by" (our team / client) when the form calls that field so.
  const personLabel = showSource && L('source').toLowerCase() === 'raised by' ? 'Entered by' : 'Raised by';
  const can = c.can;
  const later = hasLaterLevel(c.approval);
  const askTime = () => { setAsking(true); setTimeout(toStep, 150); };
  const more: MenuItem[] = [
    ...(can.ask_time && !asking ? [{ label: "Can't do it now", icon: CalendarClock, onClick: askTime }] : []),
    ...(can.raise_ncr ? [{ label: 'Raise NCR', icon: ShieldX, onClick: () => setAction('ncr') }] : []),
    ...(can.reassign ? [{ label: 'Reassign', icon: UserRoundCog, onClick: () => setAction('reassign') }] : []),
    ...(can.change_due ? [{ label: 'Change due date', icon: CalendarClock, onClick: () => setAction('due') }] : []),
    { label: downloading ? 'Preparing PDF…' : 'Download PDF', icon: Download, onClick: () => void download() },
    ...(can.cancel ? [{ label: 'Cancel record', icon: XCircle, onClick: () => setAction('cancel'), danger: true }] : []),
  ];
  const stepsWait = !form && role !== 'read';
  const sentBack = latestSendBack(c);

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={`${base}/${label.path}`} aria-label={`Back to ${label.title}`} className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{c.number}</h1>
                <span className="rounded-full border border-line px-2 py-0.5 text-[11px] font-semibold text-fg-muted">{KIND_LONG[c.kind]}</span>
                <StatusPill status={c.status} />
                {fieldOn(form, 'priority', c.priority !== 'medium' ? c.priority : null) && <PriorityPill priority={c.priority} />}
                <ClientMark source={c.source} clientRef={c.client_ref} />
                <LateBadge overdue={c.overdue} delay={c.delay_days} />
              </div>
              <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{c.site.name}</span><span className="text-fg-muted"> · {locationLabel(c.location, towers)}</span></p>
              <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-fg-muted sm:text-xs">
                <span>Due <span className={cx('font-semibold', c.overdue ? 'text-[var(--tt-danger)]' : 'text-fg')}>{c.due_date ? date(c.due_date) : 'not set'}</span></span>
                <span>Fixing: <span className="font-semibold text-fg">{fixing}</span></span>
                <span>{personLabel} <span className="font-semibold text-fg">{c.raised_by?.name || '—'}</span></span>
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {settings.error && !form && <button type="button" onClick={settings.retry} className="text-xs font-medium text-[var(--tt-danger)] underline">Form settings did not load. Retry</button>}
            {role === 'fix' && <Btn icon={Send} onClick={toStep} className="lg:hidden">Submit work</Btn>}
            {role === 'approve' && can.close && <Btn icon={Check} onClick={toStep} className="lg:hidden">{later ? 'Approve' : 'Approve & close'}</Btn>}
            {role === 'approve' && !can.close && can.send_back && <Btn variant="secondary" icon={Undo2} onClick={toStep} className="lg:hidden">Send back</Btn>}
            {role === 'direct' && <Btn variant="secondary" icon={CheckCheck} onClick={toStep} className="lg:hidden">{c.status === 'open' ? 'Fix & close' : 'Close now'}</Btn>}
            {can.edit_response && !editingWork && <Btn variant="secondary" icon={Pencil} onClick={editWork} title="Change the photos, words or costs you sent">Edit my work</Btn>}
            {can.withdraw && <Btn variant="secondary" icon={Undo2} onClick={takeBack}>Take back my work</Btn>}
            {/* Only the person who raised it fixes a wrong photo or detail, while it is open or waiting for approval. */}
            {can.edit && <Btn variant="secondary" icon={Pencil} onClick={() => setEditing(true)} title="Change the issue, its photos or details">Edit issue</Btn>}
            {can.comment && <Btn variant="secondary" icon={MessageSquare} disabled={!form} onClick={() => setAction('comment')}>Comment</Btn>}
            <MoreMenu items={more} />
          </div>
        </div>
        {c.approval && c.approval.steps.length > 0 && (
          <div className="border-t border-line pt-3">
            <LevelStepper approval={c.approval} />
          </div>
        )}
      </header>

      {(c.status === 'open' || c.status === 'responded') && <IssueBanner c={c} towers={towers} />}
      {c.time_request && <MoreTimeCard key={c.time_request.id} c={c} t={c.time_request} place={place} onDone={done} />}
      {sentBack && <SentBackCard e={sentBack} count={c.sent_back_count} />}
      {/* While it is worked on the banner says the place. */}
      {c.status !== 'open' && c.status !== 'responded' && <WhereCard where={c.where} fallback={locationLabel(c.location, towers)} />}

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {can.withdraw && !editingWork && (
            <section className="flex flex-col gap-3 rounded-xl border border-fg/40 bg-surface p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4">
              <div className="min-w-0">
                <p className="text-sm font-bold text-fg">Your work is waiting for approval</p>
                <p className="mt-0.5 text-xs text-fg-muted">Sent a wrong photo or missed something? Edit your work, or take it back. You can until someone approves it.</p>
              </div>
              <div className="flex shrink-0 gap-2">
                {can.edit_response && <Btn icon={Pencil} onClick={editWork}>Edit my work</Btn>}
                <Btn variant={can.edit_response ? 'secondary' : 'primary'} icon={Undo2} onClick={takeBack}>Take back my work</Btn>
              </div>
            </section>
          )}
          <CaseCompare c={c} form={form}
            empty={role === 'fix' ? (
              <>
                <p className="text-xs font-semibold text-fg">Your work goes here</p>
                <p className="mt-0.5 text-[11px] text-fg-muted">Fix it, then submit photos of the work below.</p>
              </>
            ) : undefined} />

          {stepsWait && <div className="h-48 animate-pulse rounded-xl bg-bg-subtle" />}
          {role === 'fix' && form && (asking && can.ask_time
            ? <AskMoreTime c={c} form={form} place={place} onDone={done} onCancel={() => setAsking(false)} />
            : <SubmitWork key={c.events.length} c={c} form={form} place={place} onDone={done} prefill={prefill} onBlocked={can.ask_time ? askTime : undefined} />)}
          {editingWork && can.edit_response && form && (
            <SubmitWork key={`ew${c.events.length}`} c={c} form={form} place={place} onDone={done} editing onCancel={() => setEditingWork(false)}
              prefill={{ text: c.response_text || '', photos: c.response_photos || [], material: c.material_cost, worker: c.worker_cost }} />
          )}
          {role === 'approve' && form && <Decide key={c.events.length} c={c} form={form} place={place} onDone={done} />}
          {role === 'approve' && form && can.fix_close && later && <FixClose key={`fc${c.events.length}`} c={c} form={form} place={place} onDone={done} folded />}
          {role === 'direct' && form && <FixClose key={`fc${c.events.length}`} c={c} form={form} place={place} onDone={done} />}

          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              {showSource && (
                <Item label={L('source')}>
                  {SOURCE_LABEL[c.source] || 'Our team'}
                  {c.source === 'client' && <span className="block text-[11px] text-fg-muted">{c.client_ref ? `Client's number ${c.client_ref}` : 'No client number'}</span>}
                </Item>
              )}
              {fieldOn(form, 'priority', c.priority !== 'medium' ? c.priority : null) && <Item label={L('priority')}><PriorityPill priority={c.priority} /></Item>}
              {fieldOn(form, 'category', c.category) && <Item label={L('category')}>{c.category || '—'}</Item>}
              {fieldOn(form, 'subcategory', c.subcategory) && <Item label={L('subcategory')}>{c.subcategory || '—'}</Item>}
              {fieldOn(form, 'work', c.work) && <Item label={L('work')}>{c.work || '—'}</Item>}
              {fieldOn(form, 'face', c.face) && <Item label={L('face')}>{c.face || '—'}</Item>}
              {fieldOn(form, 'severity', c.severity) && <Item label={L('severity')}>{c.severity ? <span className="font-semibold">{c.severity}</span> : '—'}</Item>}
              {fieldOn(form, 'agency', c.agency?.name) && <Item label={L('agency')}>{c.agency?.name || '—'}</Item>}
              <Item label={personLabel}>{c.raised_by?.name || '—'}</Item>
              <Item label={assignees.length > 1 ? `Assigned to (${assignees.length})` : 'Assigned to'}>
                {assignees.length ? assignees.map((a, i) => <span key={a.id} className="block">{a.name}{i === 0 && assignees.length > 1 && <span className="text-[11px] text-fg-muted"> · lead</span>}</span>) : OPEN_ASSIGNEE}
              </Item>
              {c.approver && <Item label="Approver (older record)">{c.approver.name}</Item>}
              <Item label="Issue date">{date(c.issue_date)}</Item>
              <Item label="Due date">
                <span className={cx(c.overdue && 'font-semibold text-[var(--tt-danger)]')}>{date(c.due_date)}</span>
                {c.original_due_date && c.original_due_date !== c.due_date && <span className="block text-[11px] text-fg-muted">first {date(c.original_due_date)}</span>}
              </Item>
              <Item label="Compliance date">{date(c.compliance_date)}</Item>
              <Item label="Delay"><span className={cx(c.delay_days > 0 && 'font-semibold text-[var(--tt-danger)]')}>{c.delay_days} day{c.delay_days === 1 ? '' : 's'}</span></Item>
              {c.sent_back_count > 0 && <Item label="Sent back">{c.sent_back_count} time{c.sent_back_count === 1 ? '' : 's'}</Item>}
              {cost && <Item label="Material cost">{money(c.material_cost)}</Item>}
              {cost && <Item label="Labour cost">{money(c.worker_cost)}</Item>}
              {cost && <Item label={`Total ${L('costs').toLowerCase()}`}><span className="font-semibold">{money(c.total_cost)}</span>{c.recover_from_agency && <span className="block text-[11px] text-fg-muted">recover from agency</span>}</Item>}
              {c.observation && <Item label="Approver's remark" wide><span className="whitespace-pre-wrap">{c.observation}</span></Item>}
            </dl>
          </Box>

          {(c.debits?.length || (DEBIT_KINDS.includes(c.kind) && form?.fields.debit?.on)) ? (
            <Box title={L('debit')} right={c.debits?.length ? <span className="text-[11px] text-fg-muted">{c.debits.length} line{c.debits.length === 1 ? '' : 's'} · {c.debit_status ? DEBIT_STATUS[c.debit_status] : 'recorded for reports'}</span> : undefined}>
              {c.debits?.length ? <><DebitList debits={c.debits} />{can.debit_decide && <DecideDebitLater c={c} place={place} onDone={done} />}</> : <p className="text-xs text-fg-muted">No one is debited on this record.{can.edit ? ' Add a debit with Edit issue.' : ''}</p>}
            </Box>
          ) : null}

          {c.extra && c.extra.fields.length > 0 && (
            <Box title="More details">
              <FormRenderer schema={{ version: 1, fields: c.extra.fields }} values={c.extra.values || {}} onChange={() => undefined} env={{ readOnly: true }} />
            </Box>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          {c.approval && c.approval.steps.length > 0 && (
            <Box title="Approval" right={<span className="text-[11px] text-fg-muted">{ROUND_LABEL[c.approval.status] || c.approval.status}</span>}>
              <ApprovalNotes approval={c.approval} />
            </Box>
          )}
          {(c.ncrs?.length || c.raised_from) ? (
            <Box title={c.raised_from ? 'Raised from' : 'Safety NCR'}>
              <ul className="space-y-1.5">
                {(c.raised_from ? [c.raised_from] : c.ncrs || []).map((n) => (
                  <li key={n.id} className="flex items-center justify-between gap-2 text-sm">
                    <Link href={`${base}/case/${n.id}`} className="font-semibold text-fg underline underline-offset-2">{n.number}</Link>
                    <span className="text-xs text-fg-muted">{STATUS_LABEL[n.status]}</span>
                  </li>
                ))}
              </ul>
            </Box>
          ) : null}
          <Box title="Notes" right={can.comment ? <Btn size="sm" variant="ghost" icon={MessageSquare} disabled={!form} onClick={() => setAction('comment')}>Comment</Btn> : undefined}>
            <CaseNotes c={c} />
          </Box>
          <Box title="Timeline" className="h-fit">
            <CaseTimeline c={c} form={form} towers={towers} />
          </Box>
        </div>
      </div>

      <CaseActionDialog action={action} c={c} form={form} onClose={() => setAction(null)} onDone={done} onNcr={(n) => router.push(`${base}/case/${n.id}`)} />
      {can.edit && <RaiseDrawer kind={c.kind} open={editing} sites={null} existing={c} onClose={() => setEditing(false)} onDone={(out) => { if (out) done(out); }} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
