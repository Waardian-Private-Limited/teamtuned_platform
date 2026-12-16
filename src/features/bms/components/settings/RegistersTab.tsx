'use client';

import React from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/safety.api';
import type { DocGroup, RegisterSettings, RegisterSettingsBody } from '../../api/safety.api';
import { DOC_GROUP_LABEL } from '../../constants/safety.constants';
import { dropErrors, otherErrors } from '../ui';

/** The settings as the form holds them: numbers as typed. `code` is kept for rows already saved (stages and records point at it). */
interface Draft {
  permits: { code: string | null; name: string; checklist_id: number | null; max_hours: string; active: boolean }[];
  topics: string[];
  docs: { code: string | null; name: string; group: DocGroup; expiry: boolean; remind_days: string; active: boolean }[];
}

const toDraft = (s: RegisterSettings): Draft => ({
  permits: s.permit_types.map((t) => ({ code: t.code, name: t.name, checklist_id: t.checklist_id, max_hours: String(t.max_hours), active: t.active })),
  topics: [...s.toolbox_topics],
  docs: s.document_types.map((t) => ({ code: t.code, name: t.name, group: t.group, expiry: t.expiry, remind_days: String(t.remind_days), active: t.active })),
});
const toBody = (d: Draft): RegisterSettingsBody => ({
  permit_types: d.permits.map((t) => ({ ...(t.code ? { code: t.code } : {}), name: t.name.trim(), checklist_id: t.checklist_id, max_hours: Number(t.max_hours), active: t.active })),
  toolbox_topics: d.topics.map((t) => t.trim()).filter(Boolean),
  document_types: d.docs.map((t) => ({ ...(t.code ? { code: t.code } : {}), name: t.name.trim(), group: t.group, expiry: t.expiry, remind_days: t.expiry ? Number(t.remind_days || 0) : 0, active: t.active })),
});

const int = (v: string) => /^\d+$/.test(v.trim());
function check(d: Draft): Record<string, string> {
  const e: Record<string, string> = {};
  const seen = new Set<string>();
  d.permits.forEach((t, i) => {
    const name = t.name.trim().toLowerCase();
    if (!name) e[`permit_types.${i}.name`] = 'Write the permit name';
    else if (seen.has(name)) e[`permit_types.${i}.name`] = 'This permit is already in the list';
    seen.add(name);
    if (!int(t.max_hours) || Number(t.max_hours) < 1 || Number(t.max_hours) > 168) e[`permit_types.${i}.max_hours`] = 'Hours: 1 to 168';
  });
  const seenDoc = new Set<string>();
  d.docs.forEach((t, i) => {
    const name = t.name.trim().toLowerCase();
    if (!name) e[`document_types.${i}.name`] = 'Write the document type';
    else if (seenDoc.has(name)) e[`document_types.${i}.name`] = 'This type is already in the list';
    seenDoc.add(name);
    if (t.expiry && t.remind_days.trim() !== '' && (!int(t.remind_days) || Number(t.remind_days) > 365)) e[`document_types.${i}.remind_days`] = 'Days: 0 to 365';
  });
  return e;
}

const iconBtn = 'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg';
const GROUPS = Object.keys(DOC_GROUP_LABEL) as DocGroup[];

/**
 * Registers: the permits to work people ask for (each with its longest window and the safety checklist asked first),
 * the toolbox talk topics to pick from, and the document types of the register (group, whether it ends, when to remind).
 * Only BMS setup sees this tab. A permit or document type a workflow stage needs is picked in Workflows.
 */
export function RegistersTab() {
  const data = useAsync(() => api.registerSettings(), []);
  const [d, setD] = React.useState<Draft | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (data.data) setD(toDraft(data.data.settings)); }, [data.data]);
  const ro = !data.data?.can.setup;

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error} <button type="button" onClick={() => void data.refetch()} className="underline">Retry</button></p>;
  if (!d || !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div>;
  const { checklists, defaults } = data.data;

  const setPermit = (i: number, p: Partial<Draft['permits'][number]>, key?: string) => {
    setD({ ...d, permits: d.permits.map((x, j) => (j === i ? { ...x, ...p } : x)) });
    if (key) setErrors((e) => dropErrors(e, `permit_types.${i}.${key}`));
  };
  const setDoc = (i: number, p: Partial<Draft['docs'][number]>, key?: string) => {
    setD({ ...d, docs: d.docs.map((x, j) => (j === i ? { ...x, ...p } : x)) });
    if (key) setErrors((e) => dropErrors(e, `document_types.${i}.${key}`));
  };

  async function save() {
    setGeneral('');
    const e = check(d!);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.saveRegisterSettings(toBody(d!));
      data.setData(out);
      showSuccess('Registers saved');
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }

  const shown = (k: string) => /^(permit_types|document_types)\.\d+\.(name|max_hours|checklist_id|remind_days)$/.test(k);
  const rest = general || otherErrors(errors, shown);
  const label = (i: number, text: string) => (i === 0 ? text : '');

  return (
    <div className="flex flex-col gap-3">
      {!ro && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" icon={RotateCcw} onClick={() => { setD(toDraft(defaults)); setErrors({}); }}>Reset to standard</Btn>
          <Btn icon={Save} loading={busy} onClick={() => void save()}>Save</Btn>
        </div>
      )}

      <Card title="Permits to work" note="What people ask for before risky work. The checklist must be all OK or Not needed to ask.">
        <ul className="space-y-3">
          {d.permits.map((t, i) => {
            const err = (f: string) => errors[`permit_types.${i}.${f}`];
            const picked = checklists.some((c) => c.id === t.checklist_id) || !t.checklist_id;
            return (
              <li key={t.code || `new-${i}`} className={cx('grid gap-2 border-b border-line/60 pb-3 last:border-0 sm:grid-cols-[1fr_7rem_1fr_auto_auto] sm:items-start', !t.active && 'opacity-70')}>
                <Field label={label(i, 'Permit')} error={err('name')}>
                  <input value={t.name} maxLength={80} disabled={ro} placeholder="Work at height" aria-label={`Permit ${i + 1} name`} onChange={(e) => setPermit(i, { name: e.target.value }, 'name')} className={inputCls(err('name'))} />
                </Field>
                <Field label={label(i, 'Most hours')} error={err('max_hours')}>
                  <input type="number" min={1} max={168} step={1} value={t.max_hours} disabled={ro} aria-label={`Permit ${i + 1} most hours`} onChange={(e) => setPermit(i, { max_hours: e.target.value }, 'max_hours')} className={inputCls(err('max_hours'))} />
                </Field>
                <Field label={label(i, 'Safety checklist')} error={err('checklist_id')}>
                  <select value={t.checklist_id ?? ''} disabled={ro} aria-label={`Permit ${i + 1} safety checklist`} aria-invalid={Boolean(err('checklist_id'))}
                    onChange={(e) => setPermit(i, { checklist_id: Number(e.target.value) || null }, 'checklist_id')} className={inputCls(err('checklist_id'))}>
                    <option value="">No checklist</option>
                    {!picked && <option value={t.checklist_id!}>Stopped checklist</option>}
                    {checklists.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
                <label className={cx('flex items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]', i === 0 ? 'sm:mt-7' : 'sm:mt-2')}>
                  <Switch checked={t.active} disabled={ro} onChange={(active) => setPermit(i, { active })} label={`Permit ${i + 1} in use`} />In use
                </label>
                {!ro && !t.code && (
                  <button type="button" aria-label={`Remove permit ${t.name || i + 1}`} onClick={() => { setD({ ...d, permits: d.permits.filter((_, j) => j !== i) }); setErrors({}); }}
                    className={cx(iconBtn, i === 0 ? 'sm:mt-6' : 'sm:mt-0')}><Trash2 className="h-4 w-4" /></button>
                )}
              </li>
            );
          })}
        </ul>
        {!d.permits.length && <p className="text-xs text-fg-muted">No permits yet.</p>}
        {!checklists.length && <p className="text-[11px] text-fg-muted">Add Safety checklists in the Checklists tab to ask them with a permit.</p>}
        {!ro && <Btn variant="secondary" icon={Plus} onClick={() => setD({ ...d, permits: [...d.permits, { code: null, name: '', checklist_id: null, max_hours: '12', active: true }] })}>Add permit</Btn>}
        <p className="text-[11px] text-fg-muted">A saved permit cannot be deleted: switch it off instead, so old permits keep their name.</p>
      </Card>

      <Card title="Toolbox talk topics" note="People pick one when they record a talk">
        <ul className="grid gap-2 sm:grid-cols-2">
          {d.topics.map((t, i) => (
            <li key={i} className="flex items-center gap-2">
              <input value={t} maxLength={160} disabled={ro} aria-label={`Topic ${i + 1}`} onChange={(e) => setD({ ...d, topics: d.topics.map((x, j) => (j === i ? e.target.value : x)) })} className={inputCls()} />
              {!ro && <button type="button" aria-label={`Remove topic ${t || i + 1}`} onClick={() => setD({ ...d, topics: d.topics.filter((_, j) => j !== i) })} className={iconBtn}><Trash2 className="h-4 w-4" /></button>}
            </li>
          ))}
        </ul>
        {!d.topics.length && <p className="text-xs text-fg-muted">No topics yet.</p>}
        {!ro && <Btn variant="secondary" icon={Plus} onClick={() => setD({ ...d, topics: [...d.topics, ''] })}>Add topic</Btn>}
      </Card>

      <Card title="Document types" note="What the document register keeps. Tests need pass or fail; a type that ends needs its end date.">
        <ul className="space-y-3">
          {d.docs.map((t, i) => {
            const err = (f: string) => errors[`document_types.${i}.${f}`];
            return (
              <li key={t.code || `new-${i}`} className={cx('space-y-2 border-b border-line/60 pb-3 last:border-0', !t.active && 'opacity-70')}>
                <div className="grid gap-2 sm:grid-cols-[1fr_12rem_auto] sm:items-start">
                  <Field label={label(i, 'Document type')} error={err('name')}>
                    <input value={t.name} maxLength={80} disabled={ro} placeholder="Steel test certificate" aria-label={`Document type ${i + 1} name`} onChange={(e) => setDoc(i, { name: e.target.value }, 'name')} className={inputCls(err('name'))} />
                  </Field>
                  <Field label={label(i, 'Group')} error={err('group')}>
                    <select value={t.group} disabled={ro} aria-label={`Document type ${i + 1} group`} onChange={(e) => setDoc(i, { group: e.target.value as DocGroup }, 'group')} className={inputCls(err('group'))}>
                      {GROUPS.map((g) => <option key={g} value={g}>{DOC_GROUP_LABEL[g]}</option>)}
                    </select>
                  </Field>
                  {!ro && !t.code && (
                    <button type="button" aria-label={`Remove document type ${t.name || i + 1}`} onClick={() => { setD({ ...d, docs: d.docs.filter((_, j) => j !== i) }); setErrors({}); }}
                      className={cx(iconBtn, i === 0 ? 'sm:mt-6' : 'sm:mt-0')}><Trash2 className="h-4 w-4" /></button>
                  )}
                </div>
                <div className="flex flex-wrap items-start gap-x-5 gap-y-2">
                  <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                    <Switch checked={t.expiry} disabled={ro} onChange={(expiry) => setDoc(i, { expiry }, 'remind_days')} label={`Document type ${i + 1} has an end date`} />Has an end date
                  </label>
                  {t.expiry && (
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-semibold text-fg sm:text-[13px]">Remind</span>
                      <input type="number" min={0} max={365} step={1} value={t.remind_days} disabled={ro} aria-label={`Document type ${i + 1} remind days before the end`} aria-invalid={Boolean(err('remind_days'))}
                        onChange={(e) => setDoc(i, { remind_days: e.target.value }, 'remind_days')} className={cx(inputCls(err('remind_days')), 'w-20')} />
                      <span className="text-xs text-fg-muted">days before it ends</span>
                    </div>
                  )}
                  <label className="flex min-h-10 items-center gap-2 text-xs font-semibold text-fg sm:text-[13px]">
                    <Switch checked={t.active} disabled={ro} onChange={(active) => setDoc(i, { active })} label={`Document type ${i + 1} in use`} />In use
                  </label>
                </div>
                {err('remind_days') && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{err('remind_days')}</p>}
              </li>
            );
          })}
        </ul>
        {!d.docs.length && <p className="text-xs text-fg-muted">No document types yet.</p>}
        {!ro && <Btn variant="secondary" icon={Plus} onClick={() => setD({ ...d, docs: [...d.docs, { code: null, name: '', group: 'other', expiry: false, remind_days: '0', active: true }] })}>Add document type</Btn>}
        <p className="text-[11px] text-fg-muted">A saved type cannot be deleted: switch it off instead, so old documents keep their type.</p>
      </Card>
    </div>
  );
}
