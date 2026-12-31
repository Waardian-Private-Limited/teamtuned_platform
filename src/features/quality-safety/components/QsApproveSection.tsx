'use client';

import React from 'react';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import * as api from '../api/qs.api';
import { money } from '../utils/qs.utils';
import { areaCls, Field, MoneyInput } from './parts';
import { DebitChoice } from './DebitEditor';
import type { QsDebitDecision } from '../types/qs.types';
import { CaseCompare } from './CaseCompare';
import { IssueBanner } from './IssueBanner';

export interface QsApproveForm {
  /** The record, to show its before and after photos and videos. */
  case_id?: number | null;
  /** The kind's form keeps costs (the server sends it from the form settings). */
  has_cost: boolean;
  material_cost: number | null;
  worker_cost: number | null;
  recover_from_agency: boolean | number;
  observation: string | null;
  /** The record's debits; `decide`: this approval closes it, so Debit or Park must be picked. */
  debit?: { total: number; decide: boolean } | null;
}

/** The record's issue next to each round's work (latest first; earlier rounds show what was sent back and why). */
function BeforeAfter({ caseId }: { caseId: number }) {
  const { data: c, loading, error } = useAsync(() => api.get(caseId), [caseId]);
  if (loading && !c) return <div className="grid gap-3 sm:grid-cols-2"><div className="h-24 animate-pulse rounded-lg bg-bg-subtle" /><div className="h-24 animate-pulse rounded-lg bg-bg-subtle" /></div>;
  if (error || !c) return error ? <p className="text-xs text-fg-muted">Photos could not be loaded: {error}</p> : null;
  return <div className="space-y-3"><IssueBanner c={c} compact /><CaseCompare c={c} form={c.form ?? null} /></div>;
}

/**
 * In the approve dialog of a Quality & Safety response (approvals inbox): the before and after photos and videos, a
 * remark on the fix and, when the kind's form keeps costs, the costs as checked and whether to recover them from the
 * agency. Prefilled from the record; reports the values to send back as `extra`.
 */
export function QsApproveSection({ form, onChange }: { form: QsApproveForm; onChange: (value: Record<string, unknown> | null, valid: boolean) => void }) {
  const [observation, setObservation] = React.useState(form.observation || '');
  const [material, setMaterial] = React.useState<number | null>(form.material_cost);
  const [worker, setWorker] = React.useState<number | null>(form.worker_cost);
  const [recover, setRecover] = React.useState(Boolean(form.recover_from_agency));

  const askDebit = Boolean(form.debit?.decide);
  const [debit, setDebit] = React.useState<QsDebitDecision | null>(null);

  React.useEffect(() => {
    onChange({
      ...(observation.trim() ? { observation: observation.trim() } : {}),
      ...(form.has_cost ? { material_cost: material, worker_cost: worker, recover_from_agency: recover } : {}),
      ...(askDebit && debit ? { debit_decision: debit } : {}),
    }, !askDebit || debit !== null);
  }, [observation, material, worker, recover, form.has_cost, askDebit, debit, onChange]);

  return (
    <div className="space-y-3">
      {form.case_id ? <BeforeAfter caseId={form.case_id} /> : null}
      <Field label="Observation" hint="Optional remark on the fix, kept on the record">
        <textarea rows={3} maxLength={2000} value={observation} onChange={(e) => setObservation(e.target.value)} aria-label="Observation" className={areaCls()} />
      </Field>
      {form.has_cost && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Material cost"><MoneyInput value={material} onChange={setMaterial} ariaLabel="Material cost" /></Field>
            <Field label="Labour cost"><MoneyInput value={worker} onChange={setWorker} ariaLabel="Labour cost" /></Field>
            <Field label="Total"><div className="flex h-10 items-center rounded-lg border border-line bg-bg-subtle px-3 text-sm font-semibold tabular-nums text-fg">{money((material || 0) + (worker || 0))}</div></Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-fg">
            <input type="checkbox" checked={recover} onChange={(e) => setRecover(e.target.checked)} className="h-4 w-4 accent-[var(--tt-primary)]" />
            Recover from agency
          </label>
        </>
      )}
      {askDebit && <DebitChoice total={form.debit?.total ?? 0} value={debit} onChange={setDebit} />}
    </div>
  );
}
