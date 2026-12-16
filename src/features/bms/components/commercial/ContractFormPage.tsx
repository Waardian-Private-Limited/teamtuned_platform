'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Check } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { orgToday } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead } from '@/features/performance/components/ui';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import * as api from '../../api/commercial.api';
import type { ContractDetail } from '../../api/commercial.api';
import { numOrNull } from '../../constants/commercial.constants';
import { otherErrors } from '../ui';
import { bodyOf, draftOf, type Draft, newDraft, sentStages, stepOf } from './contractDraft';
import { PayStep, TermsStep, WhoStep } from './contractSteps';

const STEPS = ['Who', 'How it is paid', 'Terms'];
type Errs = Record<string, string>;

/** Checks the browser can make before sending, per step. */
function localErrors(d: Draft, step: number): Errs {
  const e: Errs = {};
  const bad = (s: string) => s.trim() !== '' && !(Number(s) >= 0);
  if (step === 0) {
    if (!d.site_id) e.site_id = 'Pick the site';
    if (!d.party_id) e.party_id = d.direction === 'receivable' ? 'Pick the client' : 'Pick the company';
    if (!d.title.trim()) e.title = 'Write a title, like RCC work Tower A';
  }
  if (step === 1) {
    if (d.billing_mode !== 'stage') d.items.forEach((i, n) => { if (numOrNull(i.rate) === null || bad(i.rate)) e[`items.${n}.rate`] = 'Rate in rupees'; if (bad(i.cap)) e[`items.${n}.quantity_cap`] = 'Most quantity allowed, or leave empty'; });
    if (d.billing_mode !== 'item') {
      if (bad(d.level_value)) e.level_value = 'Rupees, like 100000';
      const total = Object.values(d.stages).reduce((a, v) => a + (Number(v) || 0), 0);
      if (total > 100.001) e.stages = `Shares add up to ${Math.round(total * 100) / 100}%, more than 100%`;
      for (const [id, v] of Object.entries(d.stages)) if (v.trim() !== '' && !(Number(v) > 0 && Number(v) <= 100)) e[`stage.${id}.pct`] = 'Share in %, like 20';
    }
  }
  if (step === 2) {
    for (const k of ['retention_pct', 'gst_pct', 'tds_pct', 'advance_recovery_pct'] as const) if (d[k].trim() !== '' && !(Number(d[k]) >= 0 && Number(d[k]) <= 100)) e[k] = '0 to 100';
    if (bad(d.advance_amount)) e.advance_amount = 'Rupees, like 50000';
    if (d.end_date && d.start_date && d.end_date < d.start_date) e.end_date = 'After the start date';
  }
  return e;
}

/**
 * Make or change a contract in three steps: who (direction, company, title, number), how it is paid (by item, by stage
 * or both) and the terms. A server error opens the step it belongs to.
 */
export function ContractFormPage({ id }: { id?: number }) {
  const router = useRouter();
  const params = useSearchParams();
  const base = useQsBase();
  const editing = Boolean(id);
  const [step, setStep] = React.useState(0);
  const [d, setD] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<Errs>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);

  const existing = useAsync(() => api.contract(id!), [id], editing);
  const meta = useAsync(() => api.meta(), [], !editing);
  React.useEffect(() => {
    if (editing) { if (existing.data && !d) setD(draftOf(existing.data)); return; }
    if (!d) setD(newDraft(Number(params.get('site')) || null, params.get('dir') === 'payable' ? 'payable' : 'receivable', orgToday()));
  }, [editing, existing.data, d, params]);
  const sites = meta.data?.sites || null;
  React.useEffect(() => { if (d && !d.site_id && sites?.length === 1) setD({ ...d, site_id: sites[0].id }); }, [d, sites]);
  const siteId = d?.site_id ?? null;
  const formRes = useAsync(() => api.contractForm(siteId!), [siteId], Boolean(siteId));
  const form = formRes.data;
  const stageOrder = (form?.stages || []).map((s) => s.id);

  const set = (p: Partial<Draft>) => setD((cur) => (cur ? { ...cur, ...p } : cur));
  const clear = (...keys: string[]) => setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !keys.some((x) => k === x || k.startsWith(`${x}.`)))));
  const pickSite = (v: number) => set({ site_id: v, party_id: null, items: [], stages: {}, level_values: {}, location_ids: [], work_types: [] });

  const next = () => {
    if (!d) return;
    const e = localErrors(d, step);
    setErrors(e);
    if (!Object.keys(e).length) setStep(step + 1);
  };

  async function save() {
    if (!d) return;
    setGeneral('');
    for (let s = 0; s < STEPS.length; s += 1) {
      const e = localErrors(d, s);
      if (Object.keys(e).length) { setErrors(e); setStep(s); return; }
    }
    const sent = sentStages(d, stageOrder);
    setBusy(true);
    try {
      const body = bodyOf(d, stageOrder);
      const out: ContractDetail = editing ? await api.updateContract(id!, body) : await api.createContract(body);
      showSuccess(editing ? 'Contract saved' : `${out.number} made as a draft`);
      router.push(`${base}/contracts/${out.id}`);
    } catch (err) {
      const f = fieldErrorsOf(err);
      // `stages.<i>` → `stage.<id>`: the stage rows are keyed by stage.
      const fields = Object.fromEntries(Object.entries(f.fields).map(([k, v]) => {
        const m = k.match(/^stages\.(\d+)\.(.+)$/);
        return [m && sent[Number(m[1])] ? `stage.${sent[Number(m[1])]}.${m[2]}` : k, v];
      }));
      setErrors(fields);
      setGeneral(f.general);
      const steps = Object.keys(fields).map((k) => stepOf(k.startsWith('stage.') ? 'stages' : k));
      if (steps.length) setStep(Math.min(...steps));
    } finally { setBusy(false); }
  }

  const backHref = editing ? `${base}/contracts/${id}` : `${base}/contracts`;
  if (existing.error) return <p className="text-sm text-[var(--tt-danger)]">{existing.error}</p>;
  if (editing && existing.data?.status === 'closed') return <p className="text-sm text-fg-muted">This contract is closed. Open it again to change it.</p>;
  if (!d) return <div className="h-96 animate-pulse rounded-xl bg-bg-subtle" />;

  const shownHere = (k: string) => stepOf(k.startsWith('stage.') ? 'stages' : k) === step;
  const stepHas = (s: number) => Object.keys(errors).some((k) => stepOf(k.startsWith('stage.') ? 'stages' : k) === s);
  const rest = general || otherErrors(errors, shownHere);
  const props = { d, set, errors, clear, form };
  const last = step === STEPS.length - 1;

  return (
    <div className="flex flex-col gap-3 pb-24">
      <PageHead title={<><Link href={backHref} aria-label="Back" className="rounded-lg p-1 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>{editing ? `Edit ${existing.data?.number || 'contract'}` : 'New contract'}</>}
        subtitle={editing ? existing.data?.title : 'Saved as a draft; make it active from the contract page'}>
        <ol className="flex gap-2">
          {STEPS.map((s, i) => (
            <li key={s} className="flex-1">
              <button type="button" onClick={() => (i <= step || editing ? setStep(i) : undefined)} aria-current={i === step ? 'step' : undefined}
                className={cx('flex min-h-11 w-full items-center gap-2 rounded-lg border px-3 text-left text-xs font-semibold sm:text-sm',
                  i === step ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : stepHas(i) ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle')}>
                <span className={cx('flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px]', i === step ? 'border-current' : 'border-line')}>
                  {i < step ? <Check className="h-3 w-3" /> : i + 1}
                </span>
                <span className="truncate">{s}</span>
              </button>
            </li>
          ))}
        </ol>
      </PageHead>

      <section className="mx-auto flex w-full max-w-4xl flex-col gap-5 rounded-xl border border-line bg-surface p-4 sm:p-6">
        {formRes.error && <p className="text-sm text-[var(--tt-danger)]">{formRes.error}</p>}
        {step === 0 && <WhoStep {...props} fixedDirection={editing} sites={editing ? null : sites} onSite={pickSite} />}
        {step === 1 && <PayStep {...props} />}
        {step === 2 && <TermsStep {...props} />}
      </section>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 py-3 shadow-[var(--tt-shadow-md)] backdrop-blur">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          {step > 0 ? <Btn variant="secondary" onClick={() => setStep(step - 1)}>Back</Btn> : <Link href={backHref} className="inline-flex h-9 items-center rounded-lg border border-line px-3.5 text-xs font-semibold text-fg hover:bg-bg-subtle sm:text-sm">Cancel</Link>}
          {!last && <Btn variant={editing ? 'secondary' : 'primary'} onClick={next} className="h-10 px-4">Next</Btn>}
          {(last || editing) && <Btn onClick={() => void save()} loading={busy} className="h-10 px-5">{editing ? 'Save' : 'Save draft'}</Btn>}
        </div>
      </div>
    </div>
  );
}
