'use client';

import React from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Switch } from '@/components/ui/Switch';
import { Btn } from '@/features/performance/components/ui';
import { Field, inputCls, PersonPicker } from '@/features/quality-safety/components/parts';
import type { LevelWho, Ref, SiteLevel, Workflow } from '../../api/setup.api';
import { WHO_OPTIONS } from '../../constants/inspections.constants';
import { Chips, PickOne } from '../ui';

/** A level as the editor holds it. */
export interface LevelDraft { key: string; name: string; who: LevelWho; people: Ref[]; role: Ref | null; stage_ids: number[]; all_must_approve: boolean }

let seq = 0;
const key = () => `l${(seq += 1)}`;
const MAX = 8;

export const toLevelDrafts = (levels: SiteLevel[]): LevelDraft[] => levels.map((l) => ({
  key: key(), name: l.name, who: l.who, people: (l.people || l.employee_ids.map((id) => ({ id, name: null }))).map((p) => ({ id: p.id, name: p.name || `#${p.id}` })),
  role: l.role ? { id: l.role.id, name: l.role.name || `#${l.role.id}` } : l.role_id ? { id: l.role_id, name: `#${l.role_id}` } : null,
  stage_ids: l.stage_ids || [], all_must_approve: Boolean(l.all_must_approve),
}));

/** Several people at one level: then "everyone must approve" means something. */
const several = (l: LevelDraft) => l.who === 'site_role' || l.who === 'site_incharge' || (l.who === 'people' && l.people.length > 1);

export const levelsBody = (levels: LevelDraft[]) => levels.map((l) => ({
  name: l.name.trim(), who: l.who, employee_ids: l.who === 'people' ? l.people.map((p) => p.id) : [], role_id: l.who === 'site_role' ? l.role?.id ?? null : null,
  stage_ids: l.stage_ids, all_must_approve: several(l) && l.all_must_approve,
}));

export function levelErrors(levels: LevelDraft[]): Record<string, string> {
  const e: Record<string, string> = {};
  levels.forEach((l, i) => {
    if (l.who === 'people' && !l.people.length) e[`approvals.levels.${i}.employee_ids`] = 'Pick at least one person';
    if (l.who === 'site_role' && !l.role) e[`approvals.levels.${i}.role_id`] = 'Pick a role';
  });
  return e;
}

/**
 * The approval levels of one site's inspections, in order. A level can apply to some stages only; a stage with no level
 * is checked by the person who raised it.
 */
export function InspectionLevels({ siteId, levels, onChange, roles, workflows, errors, readOnly }: {
  siteId: number; levels: LevelDraft[]; onChange: (v: LevelDraft[]) => void; roles: Ref[];
  /** Workflows on at the site: their stages are the "only for these stages" chips. */
  workflows: Workflow[]; errors: Record<string, string>; readOnly?: boolean;
}) {
  const set = (i: number, patch: Partial<LevelDraft>) => onChange(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: number) => {
    const next = [...levels];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const err = (i: number, f: string) => errors[`approvals.levels.${i}.${f}`];
  const iconBtn = 'flex h-9 w-9 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg disabled:opacity-30';
  const stageName = new Map(workflows.flatMap((w) => w.stages.map((s) => [s.id, s.name] as const)));

  return (
    <div className="space-y-3">
      <p className="rounded-lg border border-line bg-bg-subtle px-3 py-2 text-xs text-fg">
        No level for a stage: the person who raised it checks it (the site in-charge when they inspected it too).
      </p>
      {errors['approvals.levels'] && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors['approvals.levels']}</p>}
      <ol className="space-y-2">
        {levels.map((l, i) => {
          const known = new Set(stageName.keys());
          const lost = l.stage_ids.filter((id) => !known.has(id));
          return (
            <li key={l.key} className="space-y-4 rounded-lg border border-line p-3">
              <div className="flex items-start gap-2">
                <span className="mt-2 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-fg text-[11px] font-bold text-[var(--tt-on-primary)]">{i + 1}</span>
                <div className="min-w-0 flex-1 space-y-3">
                  <Field label="Who approves" error={err(i, 'who')}>
                    <PickOne<LevelWho> label={`Level ${i + 1} who approves`} value={l.who} disabled={readOnly} error={err(i, 'who')} options={WHO_OPTIONS}
                      onChange={(who) => set(i, { who })} />
                  </Field>
                  {l.who === 'people' && (
                    <Field label="People" error={err(i, 'employee_ids')}>
                      <div className="space-y-2">
                        {l.people.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {l.people.map((p) => (
                              <span key={p.id} className="inline-flex min-h-9 items-center gap-1 rounded-full border border-line px-3 text-xs font-semibold text-fg">
                                {p.name}
                                {!readOnly && <button type="button" aria-label={`Remove ${p.name}`} onClick={() => set(i, { people: l.people.filter((x) => x.id !== p.id) })} className="rounded-full p-0.5 text-fg-muted hover:text-fg"><X className="h-3.5 w-3.5" /></button>}
                              </span>
                            ))}
                          </div>
                        )}
                        {!readOnly && (
                          <PersonPicker ariaLabel={`Level ${i + 1} add person`} siteId={siteId} value={null} error={err(i, 'employee_ids')} placeholder="Add a person"
                            onChange={(v) => v && !l.people.some((p) => p.id === v.id) && set(i, { people: [...l.people, v] })} />
                        )}
                      </div>
                    </Field>
                  )}
                  {l.who === 'site_role' && (
                    <Field label="Role at this site" error={err(i, 'role_id')}>
                      <select aria-label={`Level ${i + 1} role`} disabled={readOnly} className={inputCls(err(i, 'role_id'))} value={l.role?.id ?? ''} onChange={(e) => set(i, { role: roles.find((r) => r.id === Number(e.target.value)) || null })}>
                        <option value="">Pick a role</option>
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </Field>
                  )}
                  <Field label="Level name" error={err(i, 'name')} hint="Optional. Shown to people on the inspection.">
                    <input value={l.name} maxLength={60} disabled={readOnly} onChange={(e) => set(i, { name: e.target.value })} aria-label={`Level ${i + 1} name`}
                      placeholder={WHO_OPTIONS.find((w) => w.value === l.who)?.label} className={inputCls(err(i, 'name'))} />
                  </Field>
                  <Field label="Only for these stages" error={err(i, 'stage_ids')} hint={l.stage_ids.length ? undefined : 'None picked: every stage.'}>
                    {workflows.length ? (
                      <div className="space-y-2">
                        {workflows.map((w) => (
                          <div key={w.id}>
                            {workflows.length > 1 && <p className="mb-1 text-[11px] font-semibold text-fg-muted">{w.name}</p>}
                            <Chips<number> label={`Level ${i + 1} stages of ${w.name}`} disabled={readOnly} error={err(i, 'stage_ids')}
                              value={l.stage_ids} options={w.stages.filter((s) => s.status !== 'removed').map((s) => ({ value: s.id, label: s.name }))}
                              onChange={(ids) => set(i, { stage_ids: [...ids.filter((id) => w.stages.some((s) => s.id === id)), ...l.stage_ids.filter((id) => !w.stages.some((s) => s.id === id))] })} />
                          </div>
                        ))}
                        {lost.length > 0 && (
                          <button type="button" disabled={readOnly} onClick={() => set(i, { stage_ids: l.stage_ids.filter((id) => known.has(id)) })} className="text-[11px] font-semibold text-fg underline">
                            Also {lost.length} stage{lost.length === 1 ? '' : 's'} of workflows not used here. Remove
                          </button>
                        )}
                      </div>
                    ) : <p className="text-xs text-fg-muted">Switch on a workflow above to pick its stages.</p>}
                  </Field>
                  {several(l) && (
                    <label className="flex items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                      <Switch checked={l.all_must_approve} disabled={readOnly} onChange={(all_must_approve) => set(i, { all_must_approve })} label={`Level ${i + 1} everyone must approve`} />
                      Everyone must approve
                      <span className="font-normal text-fg-muted">{l.all_must_approve ? '· moves on when each of them has approved' : '· off: any one of them approves'}</span>
                    </label>
                  )}
                </div>
                {!readOnly && (
                  <div className={cx('flex shrink-0 flex-col sm:flex-row')}>
                    <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn}><ArrowUp className="h-4 w-4" /></button>
                    <button type="button" aria-label="Move down" disabled={i === levels.length - 1} onClick={() => move(i, 1)} className={iconBtn}><ArrowDown className="h-4 w-4" /></button>
                    <button type="button" aria-label="Remove level" onClick={() => onChange(levels.filter((_, j) => j !== i))} className={iconBtn}><Trash2 className="h-4 w-4" /></button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ol>
      {!readOnly && levels.length < MAX && (
        <Btn variant="secondary" icon={Plus} onClick={() => onChange([...levels, { key: key(), name: '', who: levels.length ? 'site_incharge' : 'raiser', people: [], role: null, stage_ids: [], all_must_approve: false }])}>
          Add level
        </Btn>
      )}
      {levels.length > 0 && <p className="text-[11px] text-fg-muted">Each level approves in turn. Any level can send it back or reject it.</p>}
    </div>
  );
}
