'use client';

import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { Chip, FieldLabel, FieldMessage, Section, SelectField, TextField } from '@/components/ui/FormControls';
import { Switch } from '@/components/ui/Switch';
import { getOfficers } from '../../api/labour.api';
import type { Officer, RegApprovalAction, RegApprovalLevel, RegApprovalWho } from '../../types/labour.types';
import { secondaryBtn } from '../shared/Primitives';

const WHO: Array<{ value: RegApprovalWho; label: string; hint: string }> = [
  { value: 'reporting_manager', label: 'Reporting manager', hint: 'The manager of the person who asks for the correction.' },
  { value: 'site_incharge', label: 'Site in-charge', hint: "The in-charges of the labourer's site." },
  { value: 'site_role', label: 'A role at the site', hint: "People with this role at the labourer's site." },
  { value: 'people', label: 'Named people', hint: 'The same people for every site.' },
];
export const APPROVAL_ACTIONS: Array<{ value: RegApprovalAction; label: string }> = [
  { value: 'mark_out', label: 'Mark out' },
  { value: 'add_attendance', label: 'Add attendance' },
  { value: 'adjust_times', label: 'Adjust times' },
  { value: 'remove_punch', label: 'Remove a punch' },
  { value: 'set_hajri', label: 'Set hajri' },
];
const MAX = 8;

const newLevel = (who: RegApprovalWho): RegApprovalLevel => ({ name: '', who, employeeIds: [], roleId: null, actions: [], allMustApprove: false });
const isGroup = (l: RegApprovalLevel) => l.who === 'site_incharge' || l.who === 'site_role' || (l.who === 'people' && l.employeeIds.length > 1);

/** Whether a correction of this kind waits for approval under these levels. */
export const needsApproval = (levels: RegApprovalLevel[] | undefined, action: RegApprovalAction) =>
  (levels || []).some((l) => !l.actions.length || l.actions.includes(action));

/** Searches active employees by name or code and adds the one picked. */
function PersonSearch({ label, error, onPick }: { label: string; error?: string; onPick: (o: Officer) => void }) {
  const [text, setText] = useState('');
  const [items, setItems] = useState<Officer[]>([]);
  useEffect(() => {
    if (!text.trim()) { setItems([]); return undefined; }
    const t = setTimeout(() => { getOfficers(text.trim()).then((r) => setItems(r.items)).catch(() => setItems([])); }, 250);
    return () => clearTimeout(t);
  }, [text]);
  return (
    <div>
      <TextField label={label} value={text} error={error} hint="Type a name or employee code" onChange={setText} />
      {items.length > 0 && (
        <ul className="mt-1 divide-y divide-line rounded-lg border border-line">
          {items.map((o) => (
            <li key={o.id}>
              <button type="button" onClick={() => { onPick(o); setText(''); setItems([]); }} className="w-full px-3 py-2 text-left text-sm font-semibold text-fg hover:bg-bg-subtle">
                {o.name}{o.code ? <span className="font-normal text-fg-muted"> ({o.code})</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Regularization approval: who approves a correction before it changes the day, level by level. One list for every
 * site; "site in-charge" and "a role at the site" follow the labourer's own site. A level can cover only some
 * corrections; a correction no level covers is applied at once, as without levels.
 */
export function RegularizationApprovalsSection({ levels, adminsDirect, roles, names, errors, canEdit, onChange, onAdminsDirect }: {
  levels: RegApprovalLevel[]; adminsDirect: boolean; roles: Array<{ id: number; name: string }>;
  /** Names of people already on levels (from the server), by employee id. */
  names: Record<number, string>;
  errors: Record<string, string>; canEdit: boolean;
  onChange: (levels: RegApprovalLevel[]) => void; onAdminsDirect: (v: boolean) => void;
}) {
  const [picked, setPicked] = useState<Record<number, string>>({});
  const nameOf = (id: number) => picked[id] || names[id] || `Employee #${id}`;
  const err = (i: number, f: string) => errors[`regularization.approvalLevels.${i}.${f}`];
  const set = (i: number, patch: Partial<RegApprovalLevel>) => onChange(levels.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const move = (i: number, by: number) => {
    const next = [...levels];
    [next[i], next[i + by]] = [next[i + by], next[i]];
    onChange(next);
  };
  const toggleAction = (l: RegApprovalLevel, i: number, a: RegApprovalAction) => {
    const on = l.actions.includes(a);
    set(i, { actions: on ? l.actions.filter((x) => x !== a) : [...l.actions, a] });
  };

  return (
    <Section title="Regularization approval" description="Who approves a correction before it changes the day, level by level. Approvers decide in Approvals.">
      <div className="space-y-3">
        {errors['regularization.approvalLevels'] && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{errors['regularization.approvalLevels']}</p>}
        {!levels.length ? (
          <p className="text-[11px] text-fg-muted sm:text-xs">No levels: every correction is applied at once, with its reason in the audit log.</p>
        ) : (
          <ol className="space-y-2">
            {levels.map((l, i) => {
              const last = i === levels.length - 1;
              return (
                <li key={i} className="rounded-lg border border-line p-3">
                  <div className="grid gap-3 sm:grid-cols-[2rem_1fr_1fr_auto] sm:items-start">
                    <span className="mt-2 flex h-6 w-6 items-center justify-center rounded-full bg-fg text-[11px] font-semibold text-surface">{i + 1}</span>
                    <TextField label="Level name" value={l.name} maxLength={60} placeholder={WHO.find((w) => w.value === l.who)?.label} disabled={!canEdit} error={err(i, 'name')} onChange={(name) => set(i, { name })} />
                    <SelectField<RegApprovalWho> label="Who approves" value={l.who} disabled={!canEdit} error={err(i, 'who')}
                      options={WHO.map((w) => ({ value: w.value, label: w.label }))} hint={WHO.find((w) => w.value === l.who)?.hint}
                      onChange={(who) => who && set(i, { who, employeeIds: who === 'people' ? l.employeeIds : [], roleId: who === 'site_role' ? l.roleId : null })} />
                    {canEdit && (
                      <div className="flex gap-1 sm:mt-6">
                        <button type="button" aria-label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1.5 text-fg-muted hover:bg-fg/5 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="Move down" disabled={last} onClick={() => move(i, 1)} className="rounded p-1.5 text-fg-muted hover:bg-fg/5 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                        <button type="button" aria-label="Remove level" onClick={() => onChange(levels.filter((_, j) => j !== i))} className="rounded p-1.5 text-fg-muted hover:bg-fg/5"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 space-y-3 sm:pl-[2.75rem]">
                    {l.who === 'people' && (
                      <div className="space-y-2">
                        {!!l.employeeIds.length && (
                          <div className="flex flex-wrap gap-1.5">
                            {l.employeeIds.map((id) => (
                              <span key={id} className="inline-flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-fg">
                                {nameOf(id)}
                                {canEdit && <button type="button" aria-label={`Remove ${nameOf(id)}`} onClick={() => set(i, { employeeIds: l.employeeIds.filter((x) => x !== id) })}><X className="h-3 w-3" /></button>}
                              </span>
                            ))}
                          </div>
                        )}
                        {canEdit && (
                          <PersonSearch label="Add a person" error={err(i, 'employeeIds')} onPick={(o) => {
                            setPicked((p) => ({ ...p, [o.id]: o.name }));
                            if (!l.employeeIds.includes(o.id)) set(i, { employeeIds: [...l.employeeIds, o.id] });
                          }} />
                        )}
                      </div>
                    )}
                    {l.who === 'site_role' && (
                      <SelectField<number> label="Role at the site" numeric value={l.roleId} disabled={!canEdit} error={err(i, 'roleId')}
                        options={roles.map((r) => ({ value: r.id, label: r.name }))} onChange={(roleId) => set(i, { roleId: roleId ?? null })} />
                    )}
                    <div>
                      <FieldLabel label="Applies to" />
                      <div className={`flex flex-wrap gap-1.5 rounded-lg ${err(i, 'actions') ? 'border border-[var(--tt-danger)] p-1.5' : ''}`}>
                        {APPROVAL_ACTIONS.map((a) => <Chip key={a.value} active={l.actions.includes(a.value)} disabled={!canEdit} onClick={() => toggleAction(l, i, a.value)}>{a.label}</Chip>)}
                      </div>
                      <FieldMessage error={err(i, 'actions')} hint={l.actions.length ? 'Only these corrections go through this level.' : 'None picked: every correction.'} />
                    </div>
                    {isGroup(l) && (
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <p className="text-sm font-semibold text-fg">Everyone must approve</p>
                          <p className="text-[11px] text-fg-muted sm:text-xs">{l.allMustApprove ? 'It moves on only when each of them has approved.' : 'Off: any one of them approves.'}</p>
                        </div>
                        <Switch label={`Level ${i + 1} everyone must approve`} checked={l.allMustApprove} disabled={!canEdit} onChange={(allMustApprove) => set(i, { allMustApprove })} />
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ol>
        )}
        {canEdit && levels.length < MAX && (
          <button type="button" className={secondaryBtn} onClick={() => onChange([...levels, newLevel(levels.length ? 'people' : 'site_incharge')])}><Plus className="h-3.5 w-3.5" aria-hidden />Add level</button>
        )}
        {!!levels.length && (
          <>
            <p className="text-[11px] text-fg-muted sm:text-xs">Each level approves in turn; the correction is applied when the last one approves. A rejection ends it and nothing changes. A level that finds nobody goes to org admins.</p>
            <div className="flex items-center justify-between gap-4 border-t border-line pt-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-fg">Admins correct directly</p>
                <p className="text-[11px] text-fg-muted sm:text-xs">Org admins, HR mode and labour admins apply corrections at once. Off: their corrections go through the levels too.</p>
              </div>
              <Switch label="Admins correct directly" checked={adminsDirect} disabled={!canEdit} onChange={onAdminsDirect} />
            </div>
          </>
        )}
      </div>
    </Section>
  );
}
