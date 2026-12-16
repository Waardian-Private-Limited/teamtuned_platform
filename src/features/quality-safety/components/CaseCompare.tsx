'use client';

import React from 'react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import type { QsCaseDetail, QsDecision, QsForm, QsRound, QsWhen } from '../types/qs.types';
import { date, fieldLabel, money } from '../utils/qs.utils';
import { GeoChip, PhotoGrid, SectionTitle } from './parts';

// The issue (before) next to a round's work (after). The latest round shows first; earlier rounds are a tap away, each
// with what was decided on it (approved at which level, or sent back and why).

const SKEW_MS = 5 * 60000;

function WhenLine({ by, w }: { by?: string | null; w: QsWhen | null | undefined }) {
  if (!w) return null;
  const phone = w.captured_at ? Date.parse(w.captured_at) : NaN;
  const later = Number.isFinite(phone) && Math.abs(Date.parse(w.at) - phone) > SKEW_MS;
  return (
    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] text-fg-muted">
      {by && <span className="font-semibold text-fg">{by}</span>}
      <span>{by ? '· ' : ''}{formatDateTime(w.at)}</span>
      {later && <span>· done at {formatDateTime(w.captured_at)}, synced later</span>}
      <GeoChip geo={w.geo} />
    </p>
  );
}

const ROUND_TONE: Record<QsRound['outcome'], string> = { pending: 'Waiting', approved: 'Approved', sent_back: 'Sent back', withdrawn: 'Withdrawn' };

function Decision({ d }: { d: QsDecision }) {
  const back = d.type === 'sent_back' || d.type === 'withdrawn';
  const what = d.type === 'approved' ? `Approved${d.level_name ? ` · ${d.level_name}` : ''}` : d.type === 'sent_back' ? 'Sent back' : d.type === 'withdrawn' ? 'Work withdrawn' : 'Closed';
  return (
    <li className={cx('rounded-lg border px-3 py-2', back ? 'border-[var(--tt-danger)]/40' : 'border-line')}>
      <p className={cx('text-xs font-semibold', back ? 'text-[var(--tt-danger)]' : 'text-fg')}>{what}</p>
      {d.note && <p className="mt-0.5 whitespace-pre-wrap text-sm text-fg">{d.note}</p>}
      <div className="mt-1"><WhenLine by={d.by?.name} w={d} /></div>
    </li>
  );
}

function Column({ title, right, children }: { title: string; right?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-2.5 rounded-xl border border-line bg-surface p-3.5 sm:p-4">
      <SectionTitle right={right}>{title}</SectionTitle>
      {children}
    </div>
  );
}

/**
 * Before and after. `empty`: what the after side says while no work has come in (e.g. "Submit your work below").
 * Costs show when the kind's form keeps them.
 */
export function CaseCompare({ c, form, empty }: { c: QsCaseDetail; form: QsForm | null; empty?: React.ReactNode }) {
  const rounds = c.rounds || [];
  const [pick, setPick] = React.useState<number | null>(null);
  const at = pick ?? rounds.length - 1;
  const r = rounds[at] ?? null;
  const costsOn = Boolean(form?.fields.costs.on);
  const L = (k: Parameters<typeof fieldLabel>[1]) => fieldLabel(form, k);
  // A new round (work submitted again) shows the latest one again.
  React.useEffect(() => { setPick(null); }, [rounds.length]);

  return (
    <section aria-label="Before and after" className="space-y-2">
      {rounds.length > 1 && (
        <div role="tablist" aria-label="Rounds" className="flex gap-1 overflow-x-auto tt-scroll-hidden">
          {rounds.map((x, i) => (
            <button key={x.round} type="button" role="tab" aria-selected={i === at} onClick={() => setPick(i)}
              className={cx('flex h-8 shrink-0 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors',
                i === at ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line bg-surface text-fg-muted hover:text-fg')}>
              Round {x.round}
              <span className={cx('font-normal', i === at ? 'opacity-80' : x.outcome === 'sent_back' || x.outcome === 'withdrawn' ? 'text-[var(--tt-danger)]' : '')}>· {ROUND_TONE[x.outcome]}</span>
            </button>
          ))}
        </div>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <Column title="Before · issue" right={<span className="text-[11px] text-fg-muted">{date(c.issue_date)}</span>}>
          <PhotoGrid photos={c.issue_photos} empty="No photos of the issue" />
          <p className="whitespace-pre-wrap text-sm text-fg">{c.issue_text}</p>
          {c.action_required && <p className="text-xs text-fg-muted"><span className="font-semibold text-fg">{L('action')}:</span> {c.action_required}</p>}
          <div className="mt-auto border-t border-line pt-2"><WhenLine by={c.raised_by?.name} w={c.raised} /></div>
        </Column>
        <Column title={r ? `After · round ${r.round}` : 'After · work'} right={r ? <span className="text-[11px] text-fg-muted">{ROUND_TONE[r.outcome]}</span> : undefined}>
          {r ? (
            <>
              <PhotoGrid photos={r.response.photos || []} empty="No photos of the work" />
              {r.response.text ? <p className="whitespace-pre-wrap text-sm text-fg">{r.response.text}</p> : <p className="text-xs text-fg-muted">No note with the work.</p>}
              {costsOn && r.response.costs && (
                <p className="text-xs text-fg-muted">Material {money(r.response.costs.material_cost)} · Labour {money(r.response.costs.worker_cost)} · <span className="font-semibold text-fg">Total {money((r.response.costs.material_cost || 0) + (r.response.costs.worker_cost || 0))}</span></p>
              )}
              <div className="mt-auto border-t border-line pt-2"><WhenLine by={`${r.response.by?.name || 'Someone'}${r.response.direct ? ' (fixed and closed directly)' : r.response.picked_up ? ' (picked it up)' : ''}`} w={r.response} /></div>
            </>
          ) : (
            <div className="flex min-h-[8rem] flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-line p-4 text-center">
              {empty || (
                <>
                  <p className="text-xs font-semibold text-fg">{c.status === 'cancelled' ? 'Cancelled before any work' : 'Waiting for the work'}</p>
                  {c.status === 'open' && <p className="mt-0.5 text-[11px] text-fg-muted">{(c.assignees?.length ?? 0) > 1 ? `from any of ${c.assignees.map((a) => a.name).join(', ')}` : c.assigned_to ? `from ${c.assigned_to.name}` : 'from anyone at the site'}</p>}
                </>
              )}
            </div>
          )}
        </Column>
      </div>
      {r && r.decisions.length > 0 && (
        <ul className="space-y-1.5" aria-label={`Decisions on round ${r.round}`}>
          {r.decisions.map((d, i) => <Decision key={`${d.type}-${i}`} d={d} />)}
        </ul>
      )}
    </section>
  );
}
