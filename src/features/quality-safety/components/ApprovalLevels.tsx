'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Btn } from '@/features/performance/components/ui';
import type { QsForm, QsKind, QsLevel, QsLevelWho, Ref } from '../types/qs.types';
import { fieldLabel } from '../utils/qs.utils';
import { Field, inputCls, MoneyInput, PersonPicker } from './parts';

const WHO: { value: QsLevelWho; label: string }[] = [
  { value: 'raiser', label: 'Person who raised it' },
  { value: 'site_incharge', label: 'Site in-charge' },
  { value: 'site_role', label: 'A role at this site' },
  { value: 'people', label: 'Named people' },
];
const MAX = 10;

export const newLevel = (who: QsLevelWho = 'raiser'): QsLevel => ({ name: '', who, people: [], role: null, all_must_approve: false, min_cost: null, severities: [] });

/** A level of several people, where "everyone must approve" means something: 2+ named people, a site role, the site in-charge. */
const isGroup = (l: QsLevel) => (l.who === 'people' && l.people.length > 1) || l.who === 'site_role' || l.who === 'site_incharge';

/** What a kind's form allows conditions on: costs when it keeps costs, severity (names from its list) when it shows severity. */
export interface LevelConditions { costs: boolean; severities: string[] | null }
export const conditionsOf = (form: QsForm | null | undefined, severityList: string[] | null | undefined): LevelConditions => ({
  costs: Boolean(form?.fields.costs.on), severities: form?.fields.severity.on ? severityList || [] : null,
});

/** Levels as the server takes them. The last level always applies, so its conditions are dropped; so are conditions the form does not allow. */
export const levelsBody = (levels: QsLevel[], use?: LevelConditions) => levels.map((l, i) => {
  const last = i === levels.length - 1;
  return {
    name: l.name.trim(), who: l.who,
    ...(l.who === 'people' ? { employee_ids: l.people.map((p) => p.id) } : {}),
    ...(l.who === 'site_role' ? { role_id: l.role?.id ?? null } : {}),
    all_must_approve: isGroup(l) && Boolean(l.all_must_approve),
    min_cost: last || (use && !use.costs) ? null : l.min_cost,
    severities: last || (use && !use.severities) ? [] : l.severities,
  };
});

/**
 * The approval levels of one kind at one site, in order. A response goes through every level; a condition (cost,
 * severity) makes a level apply only sometimes, and the last level always applies. No levels: the person who raised it
 * checks and closes it (the site in-charge if they fixed it themselves).
 */
export function ApprovalLevels({ kind, siteId, levels, roles, errors, onChange, form, severityList }: {
  kind: QsKind; siteId: number; levels: QsLevel[]; roles: Ref[]; errors: Record<string, string>; onChange: (v: QsLevel[]) => void;
  /** The kind's form and its severity list: cost and severity conditions show only when the form keeps those fields. */
  form: QsForm | null; severityList: string[];
}) {
  const use = conditionsOf(form, severityList);
  const err = (i: number, f: string) => errors[`approvals.${kind}.levels.${i}.${f}`];
  const set = (i: number, patch: Partial<QsLevel>) => onChange(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: number) => {
    const next = [...levels];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs font-semibold text-fg sm:text-[13px]">Approval levels</p>
        {levels.length < MAX && <Btn size="sm" variant="secondary" icon={Plus} onClick={() => onChange([...levels, newLevel(levels.length ? 'people' : 'raiser')])}>Add level</Btn>}
      </div>
      {errors[`approvals.${kind}.levels`] && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors[`approvals.${kind}.levels`]}</p>}
      {!levels.length ? (
        <p className="text-[11px] text-fg-muted">No levels: the person who raised it checks the work and closes it (the site in-charge if they fixed it themselves).</p>
      ) : (
        <ol className="space-y-2">
          {levels.map((l, i) => {
            const last = i === levels.length - 1;
            return (
              <li key={i} className="rounded-lg border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-[2rem_1fr_1fr_auto] sm:items-start">
                  <span className="mt-2 flex h-6 w-6 items-center justify-center rounded-full bg-fg text-[11px] font-semibold text-surface">{i + 1}</span>
                  <Field label="Level name" error={err(i, 'name')}>
                    <input aria-label={`Level ${i + 1} name`} className={inputCls(err(i, 'name'))} value={l.name} maxLength={60} placeholder={WHO.find((w) => w.value === l.who)?.label} onChange={(e) => set(i, { name: e.target.value })} />
                  </Field>
                  <Field label="Who approves" error={err(i, 'who')}>
                    <select aria-label={`Level ${i + 1} approver`} className={inputCls(err(i, 'who'))} value={l.who} onChange={(e) => set(i, { who: e.target.value as QsLevelWho })}>
                      {WHO.map((w) => <option key={w.value} value={w.value}>{w.label}</option>)}
                    </select>
                  </Field>
                  <div className="flex gap-1 sm:mt-6">
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1.5 text-fg-muted hover:bg-fg/5 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Move down" disabled={last} onClick={() => move(i, 1)} className="rounded p-1.5 text-fg-muted hover:bg-fg/5 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                    <button type="button" aria-label="Remove level" onClick={() => onChange(levels.filter((_, j) => j !== i))} className="rounded p-1.5 text-fg-muted hover:bg-fg/5"><X className="h-3.5 w-3.5" /></button>
                  </div>
                </div>

                {l.who === 'raiser' && (
                  <p className="mt-2 text-[11px] text-fg-muted sm:pl-[2.75rem]">If they also fixed it, the site in-charge checks it instead (an org admin if there is none).</p>
                )}
                {l.who === 'people' && (
                  <div className="mt-3 sm:pl-[2.75rem]">
                    <Field label="People" error={err(i, 'employee_ids')}>
                      <div className="space-y-2">
                        {!!l.people.length && (
                          <div className="flex flex-wrap gap-1.5">
                            {l.people.map((p) => (
                              <span key={p.id} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-fg">
                                {p.name}
                                <button type="button" aria-label={`Remove ${p.name}`} onClick={() => set(i, { people: l.people.filter((x) => x.id !== p.id) })}><X className="h-3 w-3" /></button>
                              </span>
                            ))}
                          </div>
                        )}
                        <PersonPicker ariaLabel={`Level ${i + 1} add person`} siteId={siteId} anyone value={null} error={err(i, 'employee_ids')} placeholder="Add a person"
                          onChange={(v) => v && !l.people.some((p) => p.id === v.id) && set(i, { people: [...l.people, v] })} />
                      </div>
                    </Field>
                  </div>
                )}
                {l.who === 'site_role' && (
                  <div className="mt-3 sm:pl-[2.75rem]">
                    <Field label="Role at this site" error={err(i, 'role_id')}>
                      <select aria-label={`Level ${i + 1} role`} className={inputCls(err(i, 'role_id'))} value={l.role?.id ?? ''} onChange={(e) => set(i, { role: roles.find((r) => r.id === Number(e.target.value)) || null })}>
                        <option value="">Pick a role</option>
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </Field>
                  </div>
                )}
                {isGroup(l) && (
                  <div className="mt-3 sm:pl-[2.75rem]">
                    <label className="flex items-center gap-2 text-sm text-fg">
                      <input type="checkbox" aria-label={`Level ${i + 1} everyone must approve`} checked={Boolean(l.all_must_approve)} onChange={(e) => set(i, { all_must_approve: e.target.checked })} className="h-4 w-4 accent-[var(--tt-primary)]" />
                      Everyone must approve
                    </label>
                    <p className="mt-1 text-[11px] text-fg-muted">{l.all_must_approve ? 'It moves on only when each of them has approved.' : 'Off: any one of them approves.'}</p>
                  </div>
                )}

                {!last && (use.costs || use.severities) && (
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 sm:pl-[2.75rem]">
                    {use.costs && (
                      <Field label={`Only when total ${fieldLabel(form, 'costs').toLowerCase()} is at least`} error={err(i, 'min_cost')} hint="Empty: always">
                        <MoneyInput ariaLabel={`Level ${i + 1} minimum cost`} value={l.min_cost} error={err(i, 'min_cost')} onChange={(v) => set(i, { min_cost: v })} />
                      </Field>
                    )}
                    {use.severities && (
                      <Field label={`Only for ${fieldLabel(form, 'severity').toLowerCase()}`} error={err(i, 'severities')} hint="None picked: always">
                        <div className={`flex flex-wrap gap-1.5 rounded-lg ${err(i, 'severities') ? 'outline outline-1 outline-offset-4 outline-[var(--tt-danger)]' : ''}`}>
                          {/* The list's names, plus any a level still has that left the list (remove it to save). */}
                          {[...use.severities, ...l.severities.filter((x) => !use.severities!.some((y) => y.toLowerCase() === x.toLowerCase()))].map((s) => {
                            const on = l.severities.some((x) => x.toLowerCase() === s.toLowerCase());
                            const gone = !use.severities!.some((y) => y.toLowerCase() === s.toLowerCase());
                            return (
                              <button key={s} type="button" aria-pressed={on} title={gone ? 'No longer in the list' : undefined}
                                onClick={() => set(i, { severities: on ? l.severities.filter((x) => x.toLowerCase() !== s.toLowerCase()) : [...l.severities, s] })}
                                className={`rounded-full border px-2.5 py-1 text-xs ${on ? 'border-fg bg-fg text-surface' : 'border-line text-fg'} ${gone ? 'line-through' : ''}`}>{s}</button>
                            );
                          })}
                        </div>
                      </Field>
                    )}
                  </div>
                )}
                {last && (err(i, 'min_cost') || err(i, 'severities')) && <p role="alert" className="mt-2 text-xs font-medium text-[var(--tt-danger)] sm:pl-[2.75rem]">{err(i, 'min_cost') || err(i, 'severities')}</p>}
              </li>
            );
          })}
        </ol>
      )}
      {!!levels.length && (
        <p className="text-[11px] text-fg-muted">
          Each level approves in turn; the last one closes it. Any level can send it back.
        </p>
      )}
    </div>
  );
}
