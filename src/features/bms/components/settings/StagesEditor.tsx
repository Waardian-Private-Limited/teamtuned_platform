'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Switch } from '@/components/ui/Switch';
import { Btn } from '@/features/performance/components/ui';
import { Choice, Field, inputCls } from '@/features/quality-safety/components/parts';
import type { PartyTag } from '../../api/parties.api';
import type { Checklist, ProofRule, SignoffRule, Stage, StageBody, StagePer } from '../../api/setup.api';
import { PART_LABEL, PER_OPTIONS, PROOF_OPTIONS, SIGNER_TAGS, SIGNOFF_OPTIONS } from '../../constants/inspections.constants';
import { Chips, More, SwitchRow } from '../ui';

/** A stage as the editor holds it: numbers as typed. */
export interface StageDraft {
  id: number | null; key: string; name: string; checklist_id: number | null; per: StagePer; hold_point: boolean; wait_ncrs: boolean; wait_days: string; weight: string;
  signoff: SignoffRule; signoff_tags: PartyTag[]; proof: ProofRule; before_pour: boolean; needs_pour: boolean; cube_age: string;
  permit_type: string | null; document_type: string | null;
}

/** Register types a stage may need (from the register settings). */
export interface StageGateOptions { permits: { code: string; name: string; active: boolean }[]; documents: { code: string; name: string; active: boolean }[] }

let seq = 0;
const key = () => `s${(seq += 1)}`;
export const newStage = (): StageDraft => ({
  id: null, key: key(), name: '', checklist_id: null, per: 'level', hold_point: false, wait_ncrs: false, wait_days: '0', weight: '', signoff: 'none', signoff_tags: [], proof: 'photo', before_pour: false, needs_pour: false, cube_age: '',
  permit_type: null, document_type: null,
});
export const toStageDrafts = (stages: Stage[]): StageDraft[] => stages.filter((s) => s.status !== 'removed').map((s) => ({
  id: s.id, key: `id${s.id}`, name: s.name, checklist_id: s.checklist_id, per: s.per, hold_point: s.hold_point, wait_ncrs: Boolean(s.wait_ncrs), wait_days: String(s.wait_days || 0),
  weight: s.weight === null ? '' : String(s.weight), signoff: s.signoff, signoff_tags: s.signoff_tags, proof: s.proof,
  before_pour: Boolean(s.before_pour), needs_pour: Boolean(s.needs_pour), cube_age: s.cube_age === null || s.cube_age === undefined ? '' : String(s.cube_age),
  permit_type: s.permit_type || null, document_type: s.document_type || null,
}));
export const stagesBody = (list: StageDraft[]): StageBody[] => list.map((s) => ({
  ...(s.id ? { id: s.id } : {}), name: s.name.trim(), checklist_id: s.checklist_id, per: s.per, hold_point: s.hold_point, wait_ncrs: s.wait_ncrs,
  wait_days: Math.max(0, Number.parseInt(s.wait_days, 10) || 0), weight: s.weight.trim() === '' ? null : Number(s.weight),
  signoff: s.signoff, signoff_tags: s.signoff === 'none' ? [] : s.signoff_tags, proof: s.proof,
  before_pour: s.before_pour, needs_pour: s.needs_pour, cube_age: s.cube_age.trim() === '' ? null : Number.parseInt(s.cube_age, 10),
  permit_type: s.permit_type || null, document_type: s.document_type || null,
}));

export function stageErrors(list: StageDraft[]): Record<string, string> {
  const e: Record<string, string> = {};
  if (!list.length) e.stages = 'Add at least one stage';
  list.forEach((s, i) => {
    if (!s.name.trim()) e[`stages.${i}.name`] = 'Write the stage name';
    if (!s.checklist_id) e[`stages.${i}.checklist_id`] = 'Pick the checklist';
    if (s.signoff !== 'none' && !s.signoff_tags.length) e[`stages.${i}.signoff_tags`] = 'Pick who signs';
    const age = Number(s.cube_age);
    if (s.cube_age.trim() !== '' && !(Number.isInteger(age) && age >= 1 && age <= 90)) e[`stages.${i}.cube_age`] = 'Cube age in days, like 7';
  });
  const filled = list.filter((s) => s.weight.trim() !== '');
  if (filled.length) {
    const sum = filled.reduce((a, s) => a + Number(s.weight), 0);
    if (filled.length !== list.length || Math.abs(sum - 100) > 0.5) e.weights = `Fill the progress share of every stage, adding up to 100 (now ${Math.round(sum * 10) / 10})`;
  }
  return e;
}

/** Pick a register type a stage needs; a type switched off stays listed while a stage still uses it. */
function GatePick({ label, value, options, empty, error, disabled, onChange }: {
  label: string; value: string | null; options: { code: string; name: string; active: boolean }[]; empty: string; error?: string; disabled?: boolean; onChange: (v: string | null) => void;
}) {
  const list = options.filter((o) => o.active || o.code === value);
  const known = !value || list.some((o) => o.code === value);
  return (
    <select value={value ?? ''} disabled={disabled} aria-label={label} aria-invalid={Boolean(error)} onChange={(e) => onChange(e.target.value || null)} className={inputCls(error)}>
      <option value="">{empty}</option>
      {!known && <option value={value!}>{value}</option>}
      {list.map((o) => <option key={o.code} value={o.code}>{o.name}{o.active ? '' : ' (off)'}</option>)}
    </select>
  );
}

/** The stages of a workflow in order: what is checked, how often, what waits for it, and who signs. */
export function StagesEditor({ stages, onChange, checklists, errors, readOnly, gates }: {
  stages: StageDraft[]; onChange: (v: StageDraft[]) => void; checklists: Checklist[]; errors: Record<string, string>; readOnly?: boolean;
  /** Permit and document types to pick as stage needs; none: the pickers show what is saved only. */
  gates?: StageGateOptions | null;
}) {
  const set = (i: number, patch: Partial<StageDraft>) => onChange(stages.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i: number, by: number) => {
    const next = [...stages];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const err = (i: number, f: string) => errors[`stages.${i}.${f}`];
  const iconBtn = 'flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg disabled:opacity-30';
  const active = checklists.filter((c) => c.status === 'active');

  return (
    <div className="space-y-2">
      {errors.stages && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.stages}</p>}
      <ol className="space-y-2">
        {stages.map((s, i) => {
          const picked = checklists.find((c) => c.id === s.checklist_id);
          const options = picked && picked.status !== 'active' ? [picked, ...active] : active;
          const has = (f: string) => Boolean(err(i, f));
          return (
            <li key={s.key} className={cx('space-y-4 rounded-lg border p-3', Object.keys(errors).some((k) => k.startsWith(`stages.${i}.`)) ? 'border-[var(--tt-danger)]/50' : 'border-line')}>
              <div className="flex items-start gap-2">
                <span className="mt-2.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fg text-[11px] font-bold text-[var(--tt-on-primary)]">{i + 1}</span>
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-2">
                  <Field label="Stage name" error={err(i, 'name')}>
                    <input value={s.name} maxLength={120} disabled={readOnly} onChange={(e) => set(i, { name: e.target.value })} aria-label={`Stage ${i + 1} name`} placeholder="Reinforcement" className={inputCls(err(i, 'name'))} />
                  </Field>
                  <Field label="Checklist" error={err(i, 'checklist_id')}>
                    <select value={s.checklist_id ?? ''} disabled={readOnly} onChange={(e) => set(i, { checklist_id: Number(e.target.value) || null })} aria-label={`Stage ${i + 1} checklist`} aria-invalid={has('checklist_id')} className={inputCls(err(i, 'checklist_id'))}>
                      <option value="">Pick a checklist</option>
                      {(['quality', 'safety'] as const).map((p) => {
                        const group = options.filter((c) => c.part === p);
                        return group.length ? (
                          <optgroup key={p} label={PART_LABEL[p]}>
                            {group.map((c) => <option key={c.id} value={c.id}>{c.name}{c.status !== 'active' ? ' (stopped)' : ''}</option>)}
                          </optgroup>
                        ) : null;
                      })}
                    </select>
                  </Field>
                </div>
                {!readOnly && (
                  <div className="flex shrink-0 flex-col sm:flex-row">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" disabled={i === stages.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Delete stage" onClick={() => onChange(stages.filter((_, j) => j !== i))} className={iconBtn}><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </div>

              <div className="grid gap-4 pl-8 sm:grid-cols-2">
                <Field label="How often" error={err(i, 'per')} hint={s.per === 'pour' ? 'One for each pour of the level.' : 'One for each level (floor / slab).'}>
                  <Choice<StagePer> ariaLabel={`Stage ${i + 1} how often`} value={s.per} options={PER_OPTIONS} onChange={(per) => !readOnly && set(i, { per })} />
                </Field>
                <Field label="Wait days after the previous stage" error={err(i, 'wait_days')} hint="0: no wait. e.g. 7 for de-shuttering after the pour.">
                  <input type="number" min={0} max={365} step={1} value={s.wait_days} disabled={readOnly} onChange={(e) => set(i, { wait_days: e.target.value })} aria-label={`Stage ${i + 1} wait days`} className={cx(inputCls(err(i, 'wait_days')), 'sm:max-w-[8rem]')} />
                </Field>
              </div>
              <div className="space-y-3 pl-8">
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                    <Switch checked={s.hold_point} disabled={readOnly} onChange={(hold_point) => set(i, { hold_point })} label={`Stage ${i + 1} hold point`} />
                    Hold point: approval needed
                  </label>
                  <p className="mt-1 text-[11px] text-fg-muted">On: later stages cannot be raised until this stage is approved. Off: they can be raised at any time.</p>
                </div>
                <div>
                  <label className="flex items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                    <Switch checked={s.wait_ncrs} disabled={readOnly} onChange={(wait_ncrs) => set(i, { wait_ncrs })} label={`Stage ${i + 1} wait for NCRs`} />
                    NCRs must be closed
                  </label>
                  <p className="mt-1 text-[11px] text-fg-muted">On: later stages also wait until the NCRs and safety observations from this stage&apos;s Not OK checks are closed. Off: open NCRs do not stop the next stage.</p>
                </div>
              </div>

              <div className="space-y-3 pl-8">
                <Field label="Client sign-off" error={err(i, 'signoff')} hint={s.signoff === 'required' ? 'After our approvals, it waits until someone records the client sign-off.' : s.signoff === 'optional' ? 'A sign-off can be recorded; nothing waits for it.' : undefined}>
                  <Choice<SignoffRule> ariaLabel={`Stage ${i + 1} sign-off`} value={s.signoff} options={SIGNOFF_OPTIONS}
                    onChange={(signoff) => !readOnly && set(i, { signoff, signoff_tags: signoff !== 'none' && !s.signoff_tags.length ? ['customer', 'consultant'] : s.signoff_tags })} />
                </Field>
                {s.signoff !== 'none' && (
                  <>
                    <Field label="Who signs" error={err(i, 'signoff_tags')}>
                      <Chips<PartyTag> label={`Stage ${i + 1} who signs`} value={s.signoff_tags} options={SIGNER_TAGS} error={err(i, 'signoff_tags')} disabled={readOnly} onChange={(signoff_tags) => set(i, { signoff_tags })} />
                    </Field>
                    <Field label="Proof" error={err(i, 'proof')} hint="A photo of the signed page, or the signed PDF.">
                      <Choice<ProofRule> ariaLabel={`Stage ${i + 1} proof`} value={s.proof} options={PROOF_OPTIONS} onChange={(proof) => !readOnly && set(i, { proof })} />
                    </Field>
                  </>
                )}
              </div>

              <div className="pl-8">
                <More label="More" open={has('weight') || has('cube_age') || has('before_pour') || has('needs_pour') || has('permit_type') || has('document_type') || Boolean(errors.weights)}>
                  <Field label="Progress share %" error={err(i, 'weight')} hint="Optional. Fill it for every stage, adding up to 100.">
                    <input type="number" min={0} max={100} step="any" value={s.weight} disabled={readOnly} onChange={(e) => set(i, { weight: e.target.value })} aria-label={`Stage ${i + 1} progress share`} className={cx(inputCls(err(i, 'weight')), 'sm:max-w-[8rem]')} />
                  </Field>
                  <SwitchRow label="Concrete can be poured only after this is approved" hint="A pour cannot start at the place until this stage is approved there."
                    checked={s.before_pour} disabled={readOnly} onChange={(before_pour) => set(i, { before_pour })} />
                  <SwitchRow label="Raise only after the concrete is poured" hint="Per pour: only for a pour that is recorded and finished. Per level: only when every pour of the level is finished. Use it for the post-pour check."
                    checked={s.needs_pour} disabled={readOnly} onChange={(needs_pour) => set(i, { needs_pour })} />
                  <Field label="Raise only after cube results of these days passed" error={err(i, 'cube_age')} hint="Days, like 7 for de-shuttering. Empty: no wait for cubes.">
                    <input type="number" min={1} max={90} step={1} value={s.cube_age} disabled={readOnly} onChange={(e) => set(i, { cube_age: e.target.value })} aria-label={`Stage ${i + 1} cube age in days`} placeholder="No" className={cx(inputCls(err(i, 'cube_age')), 'sm:max-w-[8rem]')} />
                  </Field>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Permit needed" error={err(i, 'permit_type')} hint="Raised only while an approved permit of this type covers the place.">
                      <GatePick label={`Stage ${i + 1} permit needed`} value={s.permit_type} options={gates?.permits || []} empty="No permit" error={err(i, 'permit_type')} disabled={readOnly}
                        onChange={(permit_type) => set(i, { permit_type })} />
                    </Field>
                    <Field label="Document needed" error={err(i, 'document_type')} hint="Raised only while a valid document of this type exists (a test must pass).">
                      <GatePick label={`Stage ${i + 1} document needed`} value={s.document_type} options={gates?.documents || []} empty="No document" error={err(i, 'document_type')} disabled={readOnly}
                        onChange={(document_type) => set(i, { document_type })} />
                    </Field>
                  </div>
                </More>
              </div>
            </li>
          );
        })}
      </ol>
      {errors.weights && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors.weights}</p>}
      {!readOnly && <Btn variant="secondary" icon={Plus} onClick={() => onChange([...stages, newStage()])}>Add stage</Btn>}
    </div>
  );
}
