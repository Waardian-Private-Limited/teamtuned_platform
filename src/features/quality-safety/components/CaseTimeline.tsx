'use client';

import React from 'react';
import {
  Ban, CalendarClock, Check, CheckCheck, CircleDot, Flag, MessageSquare, Pencil, Undo2, UserRoundCog, Wrench,
} from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { BLOCK_LABEL, EVENT_LABEL, PRIORITY_LABEL, SOURCE_LABEL } from '../constants/qs.constants';
import type { QsBlockReason, QsCaseDetail, QsEvent, QsEventType, QsFieldKey, QsForm, QsRound } from '../types/qs.types';
import { fieldLabel, money, shortDate } from '../utils/qs.utils';
import { GeoChip, PhotoGrid } from './parts';

// Every step of a record, oldest first, grouped by round: the issue (raised, edits, early comments), then each try at
// fixing it with its decisions and what followed (a send back, a new due date, comments).

const ICON: Record<QsEventType, React.ComponentType<{ className?: string }>> = {
  raised: Flag, edited: Pencil, responded: Wrench, approved: Check, sent_back: Undo2, closed: CheckCheck,
  reassigned: UserRoundCog, due_changed: CalendarClock, comment: MessageSquare, cancelled: Ban, withdrawn: Undo2,
};
/** Outlined red for what turned it back; solid ink for what moved it forward. */
const TONE: Partial<Record<QsEventType, 'ink' | 'danger'>> = { approved: 'ink', closed: 'ink', responded: 'ink', sent_back: 'danger', cancelled: 'danger', withdrawn: 'danger' };

const SKEW_MS = 5 * 60000;

/** Edited fields in plain words, named as the kind's form names them. */
function editLabel(k: string, form: QsForm | null): string {
  const F: Record<string, QsFieldKey> = {
    location_id: 'location', category: 'category', subcategory: 'subcategory', source: 'source', priority: 'priority', work: 'work', face: 'face', severity: 'severity',
    action_required: 'action', agency_name: 'agency', contractor_id: 'agency', party_id: 'agency',
  };
  if (k === 'location_id') return `${fieldLabel(form, 'location')} (tower / area)`;
  if (k === 'debits' || k === 'debit_decision') return fieldLabel(form, 'debit');
  if (F[k]) return fieldLabel(form, F[k]);
  return ({
    level: 'Level', zone: 'Pour / zone', location_text: 'Exact spot', assigned_to: 'Assigned to', assignees: 'Assigned to', client_ref: "Client's number", issue_date: 'Issue date', due_date: 'Due date',
    issue_text: 'Issue', issue_photos: 'Photos', extra_values: 'More details',
    response_text: 'Work done', response_photos: 'Work photos', material_cost: 'Material cost', worker_cost: 'Labour cost',
  } as Record<string, string>)[k] || k.replace(/_/g, ' ');
}

const isDay = (v: unknown) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);

/** Names of several people ("Asha, Ravi"), or "Open" when nobody is assigned. */
const namesText = (names: unknown, ids?: unknown): string => {
  const list = Array.isArray(names) ? names : [];
  if (!list.length) return Array.isArray(ids) && ids.length ? `${ids.length} ${ids.length === 1 ? 'person' : 'people'}` : 'Open';
  return list.map((n) => (n ? String(n) : 'someone')).join(', ');
};

/** A from / to value in words: dates short, people by name, file lists by count, empty as "none". */
function value(k: string, v: unknown, name: unknown, towers: Record<string, string>): string {
  if (name) return String(name);
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return k === 'assigned_to' || k === 'assignees' ? 'Open' : 'none';
  if (k === 'source' && typeof v === 'string') return SOURCE_LABEL[v as keyof typeof SOURCE_LABEL] || v;
  if (k === 'priority' && typeof v === 'string') return PRIORITY_LABEL[v as keyof typeof PRIORITY_LABEL] || v;
  // Debit lines come as text ("Contractor – Labourer: 500"), one per line.
  if (k === 'debits' && Array.isArray(v)) return v.map(String).join('\n');
  if (Array.isArray(v)) return `${v.length} file${v.length === 1 ? '' : 's'}`;
  if (k === 'location_id' && typeof v === 'string') return towers[v] || v;
  if (isDay(v)) return shortDate(v as string);
  if (typeof v === 'object') return 'name' in (v as object) ? String((v as { name: unknown }).name) : '…';
  return String(v);
}

interface Change { label: string; from: string; to: string; long: boolean }

function changesOf(e: QsEvent, form: QsForm | null, towers: Record<string, string>): Change[] {
  const d = (e.data || {}) as Record<string, unknown>;
  const changes = (d.changes || {}) as Record<string, { from?: unknown; to?: unknown; from_name?: unknown; to_name?: unknown; from_names?: unknown; to_names?: unknown }>;
  // A picked agency shows once, by name.
  const keys = Object.keys(changes).filter((k) => !((k === 'contractor_id' || k === 'party_id') && 'agency_name' in changes));
  return keys.map((k) => {
    const ch = changes[k] || {};
    // Several people: their names, lead first.
    const many = k === 'assignees';
    const from = many ? namesText(ch.from_names, ch.from) : value(k, ch.from, ch.from_name, towers);
    const to = many ? namesText(ch.to_names, ch.to) : value(k, ch.to, ch.to_name, towers);
    return { label: editLabel(k, form), from, to, long: k === 'issue_text' || k === 'debits' || from.length + to.length > 60 };
  });
}

const who = (e: QsEvent) => e.actor?.name || 'Someone';

/** One plain sentence per entry: "Diya Joshi approved · Site engineer". */
function sentence(e: QsEvent): React.ReactNode {
  const d = (e.data || {}) as Record<string, unknown>;
  const name = <span className="font-semibold">{who(e)}</span>;
  switch (e.type) {
    case 'raised': return <>{name} raised it</>;
    case 'edited': return d.part === 'response' ? <>{name} edited the work they sent</> : d.part === 'debit' ? <>{name} decided the debit</> : <>{name} edited the issue</>;
    case 'responded': return <>{name} {d.direct ? 'fixed it' : d.picked_up ? 'picked it up and submitted the work' : 'submitted the work'}</>;
    case 'approved': return <>{name} approved{d.level_name ? <span className="text-fg-muted"> · {String(d.level_name)}</span> : null}</>;
    case 'sent_back': return <>{name} sent it back{e.note ? <>: <span className="font-medium">{e.note}</span></> : null}</>;
    case 'withdrawn': return <>{name} took back the work to change it</>;
    case 'closed': return d.direct
      ? <>{name} closed it directly, <span className="font-semibold text-[var(--tt-danger)]">no separate check</span>{d.skipped_levels ? <span className="text-fg-muted"> · remaining levels skipped</span> : null}</>
      : <>{name} closed it</>;
    case 'reassigned': {
      // Several people (from_names / to_names); older events carry only the lead.
      if ('from_names' in d || 'to_names' in d) {
        const toList = Array.isArray(d.to_names) ? d.to_names : [];
        return toList.length
          ? <>{name} reassigned it <span className="text-fg-muted">{namesText(d.from_names, d.from)} → </span><span className="font-medium">{namesText(d.to_names, d.to)}</span></>
          : <>{name} made it open to anyone at the site</>;
      }
      const from = d.assigned_from_name ? String(d.assigned_from_name) : d.assigned_from ? 'someone' : 'Open';
      const to = d.assigned_to_name ? String(d.assigned_to_name) : d.assigned_to ? 'someone' : null;
      if ('assigned_from' in d || 'assigned_to' in d) {
        return to ? <>{name} reassigned it <span className="text-fg-muted">{from} → </span><span className="font-medium">{to}</span></> : <>{name} made it open to anyone at the site</>;
      }
      if ('approver_from' in d || 'approver_to' in d) return <>{name} changed the approver <span className="text-fg-muted">{String(d.approver_from_name ?? '—')} → </span><span className="font-medium">{String(d.approver_to_name ?? '—')}</span></>;
      return <>{name} reassigned it</>;
    }
    case 'due_changed': return <>{name} {d.part === 'time_request' ? 'gave more time:' : 'changed'} due date <span className="text-fg-muted">{value('due_date', d.from, null, {})} → </span><span className="font-medium">{value('due_date', d.to, null, {})}</span></>;
    case 'comment':
      if (d.part === 'time_request') {
        const why = BLOCK_LABEL[d.reason_type as QsBlockReason] || 'Other reason';
        if (d.state === 'asked') return <>{name} cannot do it now: <span className="font-semibold">{why}</span> <span className="text-fg-muted">{value('due_date', d.due_before, null, {})} → </span><span className="font-medium">{value('due_date', d.suggested_due, null, {})}</span></>;
        return <>{name} {d.state === 'declined' ? 'did not give a new date' : 'took back the request for a new date'}</>;
      }
      return <>{name} commented</>;
    case 'cancelled': return <>{name} cancelled it{e.note ? <>: <span className="font-medium">{e.note}</span></> : null}</>;
    default: return <>{name} · {EVENT_LABEL[e.type as QsEventType] || String(e.type)}</>;
  }
}

/** Notes shown under the sentence (sent back and cancelled carry theirs in it). */
const noteBelow = (e: QsEvent) => Boolean(e.note) && e.type !== 'sent_back' && e.type !== 'cancelled';

/** Costs given with the work or by an approver, and the recover flag. */
function costLines(e: QsEvent): string[] {
  const d = (e.data || {}) as Record<string, unknown>;
  const src = (e.type === 'approved' ? (d.input || {}) : d) as Record<string, unknown>;
  const out: string[] = [];
  if (src.material_cost !== undefined && src.material_cost !== null) out.push(`Material ${money(Number(src.material_cost))}`);
  if (src.worker_cost !== undefined && src.worker_cost !== null) out.push(`Labour ${money(Number(src.worker_cost))}`);
  if (src.recover_from_agency) out.push('Recover from agency');
  if (e.type === 'closed' && src.debit_decision) out.push(src.debit_decision === 'debit' ? 'Debited' : 'Debit parked');
  return out;
}

function When({ e }: { e: QsEvent }) {
  const server = Date.parse(e.created_at);
  const phone = e.captured_at ? Date.parse(e.captured_at) : NaN;
  const later = Number.isFinite(phone) && Number.isFinite(server) && Math.abs(server - phone) > SKEW_MS;
  return (
    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-fg-muted">
      <time dateTime={e.created_at}>{formatDateTime(e.created_at)}</time>
      {later && <span>· done at {formatDateTime(e.captured_at)}, synced later</span>}
      <GeoChip geo={e.geo} />
    </p>
  );
}

function Entry({ e, form, towers }: { e: QsEvent; form: QsForm | null; towers: Record<string, string> }) {
  const Icon = e.type === 'comment' && e.data?.part === 'time_request' ? CalendarClock : ICON[e.type] || CircleDot;
  const tone = TONE[e.type];
  const lines = e.type === 'edited' ? changesOf(e, form, towers) : [];
  const costs = costLines(e);
  const d = (e.data || {}) as Record<string, unknown>;
  return (
    <li className="relative pb-4 pl-9 last:pb-0">
      <span className={cx('absolute left-0 top-0 flex h-6 w-6 items-center justify-center rounded-full border',
        tone === 'ink' ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : tone === 'danger' ? 'border-[var(--tt-danger)] bg-surface text-[var(--tt-danger)]' : 'border-line bg-surface text-fg-muted')}>
        <Icon className="h-3 w-3" />
      </span>
      <p className="text-xs leading-5 text-fg sm:text-[13px]">{sentence(e)}</p>
      <When e={e} />
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-1 rounded-lg border border-line/70 bg-bg-subtle/50 px-2.5 py-2">
          {lines.map((l) => (
            <li key={l.label} className="text-xs text-fg">
              <span className="font-semibold">{l.label}</span>
              {l.long ? (
                <>
                  <span className="mt-0.5 block whitespace-pre-wrap text-fg-muted line-through decoration-fg-subtle">{l.from}</span>
                  <span className="block whitespace-pre-wrap">{l.to}</span>
                </>
              ) : <span className="text-fg-muted"> {l.from} → </span>}
              {!l.long && <span className="font-medium">{l.to}</span>}
            </li>
          ))}
        </ul>
      )}
      {e.type === 'sent_back' && (d.due_from || d.due_to) ? <p className="mt-1 text-xs text-fg-muted">Due date {value('due_date', d.due_from, null, {})} → <span className="font-medium text-fg">{value('due_date', d.due_to, null, {})}</span></p> : null}
      {noteBelow(e) && <p className="mt-1 whitespace-pre-wrap text-sm text-fg">{e.note}</p>}
      {costs.length > 0 && <p className="mt-1 text-xs text-fg-muted">{costs.join(' · ')}</p>}
      {e.photos && e.photos.length > 0 && <div className="mt-1.5"><PhotoGrid photos={e.photos} size="xs" /></div>}
    </li>
  );
}

const OUTCOME: Record<QsRound['outcome'], string> = { pending: 'Waiting for approval', approved: 'Approved', sent_back: 'Sent back', withdrawn: 'Withdrawn' };

interface Group { key: string; title: string; outcome?: QsRound['outcome']; events: QsEvent[] }

/** Splits the timeline at each submitted work: "Raised", then "Round 1", "Round 2"… */
function groups(events: QsEvent[], rounds: QsRound[]): Group[] {
  const out: Group[] = [{ key: 'raised', title: 'Raised', events: [] }];
  let n = 0;
  for (const e of events) {
    if (e.type === 'responded') {
      n += 1;
      out.push({ key: `r${n}`, title: `Round ${n}`, outcome: rounds[n - 1]?.outcome, events: [] });
    }
    out[out.length - 1].events.push(e);
  }
  return out.filter((g) => g.events.length);
}

/** The full timeline of a record, grouped by round; each entry with who, when (and the phone's time if synced later), where, and its files. */
export function CaseTimeline({ c, form, towers }: { c: QsCaseDetail; form: QsForm | null; towers: Record<string, string> }) {
  if (!c.events.length) return <p className="text-xs text-fg-muted">Nothing yet.</p>;
  const list = groups(c.events, c.rounds || []);
  return (
    <div className="space-y-4">
      {list.map((g) => (
        <section key={g.key} aria-label={g.title}>
          <div className="mb-2 flex items-center gap-2">
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-fg">{g.title}</h4>
            {g.outcome && (
              <span className={cx('rounded-full border px-1.5 py-px text-[10px] font-semibold',
                g.outcome === 'approved' ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : g.outcome === 'sent_back' || g.outcome === 'withdrawn' ? 'border-[var(--tt-danger)]/40 text-[var(--tt-danger)]' : 'border-line text-fg-muted')}>
                {OUTCOME[g.outcome]}
              </span>
            )}
            <span className="h-px flex-1 bg-line" />
          </div>
          <ol className="relative before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-line">
            {g.events.map((e) => <Entry key={e.id} e={e} form={form} towers={towers} />)}
          </ol>
        </section>
      ))}
    </div>
  );
}
