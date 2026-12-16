'use client';

import React from 'react';
import Link from 'next/link';
import { Check, Minus, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import type { Answer, InspectionDetail, RoundAnswer } from '../../api/inspections.api';
import type { ChecklistItem } from '../../api/setup.api';
import { RESULT_LABEL } from '../../constants/inspections.constants';

const ANSWER_WORD: Record<Answer, string> = { ok: 'OK', not_ok: 'Not OK', na: 'N.A.' };

/** "allowed 20–25 mm", "at least 20 mm", or nothing. */
export function rangeText(it: Pick<ChecklistItem, 'min' | 'max' | 'unit'>): string {
  const u = it.unit ? ` ${it.unit}` : '';
  const has = (v: number | null | undefined) => v !== null && v !== undefined;
  if (has(it.min) && has(it.max)) return `allowed ${it.min}–${it.max}${u}`;
  if (has(it.min)) return `at least ${it.min}${u}`;
  if (has(it.max)) return `at most ${it.max}${u}`;
  return '';
}

export function AnswerBadge({ answer }: { answer: Answer | null }) {
  if (!answer) return <span className="text-[11px] text-fg-muted">No answer</span>;
  return (
    <span className={cx('inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-bold',
      answer === 'ok' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      answer === 'not_ok' && 'border-[var(--tt-danger)] text-[var(--tt-danger)]',
      answer === 'na' && 'border-line text-fg-muted')}>
      {answer === 'ok' ? <Check className="h-3 w-3" /> : answer === 'not_ok' ? <X className="h-3 w-3" /> : <Minus className="h-3 w-3" />}
      {ANSWER_WORD[answer]}
    </span>
  );
}

/**
 * The answers of one round, item by item (OK / Not OK / N.A., the value with its unit, remark, photos, the NCR raised
 * for it). With several rounds, a switcher picks the round; on the latest round, an item answered differently before
 * says so.
 */
export function AnswersView({ ins, base }: { ins: InspectionDetail; base: string }) {
  const rounds = ins.rounds;
  const [at, setAt] = React.useState(rounds.length);
  React.useEffect(() => setAt(rounds.length), [rounds.length]);
  const round = rounds.find((r) => r.round === at) || rounds[rounds.length - 1];
  if (!round) return null;
  const prev = rounds.find((r) => r.round === round.round - 1) || null;
  const byId = new Map(round.answers.map((a) => [a.item_id, a]));
  const items: ChecklistItem[] = ins.checklist?.items || round.answers.map((a) => ({ id: a.item_id, text: a.item_id, type: 'check', major: false, photo: 'not_ok' }));
  const caseOf = (id?: string) => ins.cases.filter((c) => c.item_id === id);
  const latest = round.round === rounds[rounds.length - 1]?.round;

  return (
    <div className="space-y-3">
      {rounds.length > 1 && (
        <div className="overflow-x-auto tt-scroll-hidden">
          <SegmentedControl<string> fitText value={String(round.round)} onChange={(v) => setAt(Number(v))}
            options={rounds.map((r) => ({ value: String(r.round), label: `Round ${r.round}${r.result ? ` · ${RESULT_LABEL[r.result]}` : ''}` }))} />
        </div>
      )}
      <p className="text-[11px] text-fg-muted">
        Inspected by <span className="font-semibold text-fg">{round.submitted_by?.name || '—'}</span> · {formatDateTime(round.created_at)}
        {round.result && <> · <span className={cx('font-semibold', round.result === 'rejected' ? 'text-[var(--tt-danger)]' : 'text-fg')}>{RESULT_LABEL[round.result]}</span></>}
      </p>
      <ol className="divide-y divide-line/60 rounded-lg border border-line">
        {items.map((it, i) => {
          const a: RoundAnswer | undefined = it.id ? byId.get(it.id) : undefined;
          const before = latest && prev && it.id ? prev.answers.find((x) => x.item_id === it.id) : undefined;
          const changed = before && before.answer !== a?.answer;
          const cases = caseOf(it.id);
          return (
            <li key={it.id || i} className={cx('space-y-1.5 p-3', a?.answer === 'not_ok' && 'bg-[var(--tt-danger-soft)]/40')}>
              <div className="flex items-start justify-between gap-3">
                <p className="min-w-0 text-sm text-fg">
                  <span className="mr-1.5 text-fg-muted">{i + 1}.</span>{it.text}
                  {it.major && <span className="ml-1.5 whitespace-nowrap rounded-full border border-fg/40 px-1.5 py-0.5 text-[10px] font-semibold text-fg">Stops work</span>}
                </p>
                <AnswerBadge answer={a?.answer ?? null} />
              </div>
              {a?.value !== null && a?.value !== undefined && (
                <p className="text-xs text-fg"><span className="font-semibold tabular-nums">{a.value}{it.unit ? ` ${it.unit}` : ''}</span>{rangeText(it) && <span className="text-fg-muted"> · {rangeText(it)}</span>}</p>
              )}
              {a?.text && <p className="whitespace-pre-wrap text-xs text-fg">{a.text}</p>}
              {a?.remark && <p className="whitespace-pre-wrap text-xs text-fg"><span className="font-semibold">Remark:</span> {a.remark}</p>}
              {a && a.photos.length > 0 && <PhotoGrid photos={a.photos} size="xs" />}
              {changed && <p className="text-[11px] text-fg-muted">Round {prev!.round}: {before?.answer ? ANSWER_WORD[before.answer] : 'no answer'}{before?.value !== null && before?.value !== undefined ? ` (${before.value}${it.unit ? ` ${it.unit}` : ''})` : ''}</p>}
              {cases.length > 0 && (
                <p className="flex flex-wrap gap-2 text-[11px]">
                  {cases.map((c) => <Link key={c.id} href={`${base}/case/${c.id}`} className="font-semibold text-fg underline underline-offset-2">{c.kind === 'safety' ? 'Safety observation' : 'NCR'} {c.number}</Link>)}
                </p>
              )}
            </li>
          );
        })}
      </ol>
      {(round.note || round.photos.length > 0) && (
        <div className="space-y-2">
          {round.note && <p className="whitespace-pre-wrap text-sm text-fg"><span className="font-semibold">Note:</span> {round.note}</p>}
          {round.photos.length > 0 && <PhotoGrid photos={round.photos} size="sm" />}
        </div>
      )}
    </div>
  );
}
