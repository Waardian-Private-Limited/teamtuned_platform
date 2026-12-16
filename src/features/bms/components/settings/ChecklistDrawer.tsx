'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Drawer } from '@/components/ui/Drawer';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { Choice, Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/setup.api';
import type { BmsPart, Checklist, ChecklistBody, GpsRule } from '../../api/setup.api';
import { PART_LABEL } from '../../constants/inspections.constants';
import { dropErrors, More, otherErrors, PickOne, SwitchRow } from '../ui';
import { ChecklistItems, itemErrors, itemsBody, newItem, toItemDrafts, type ItemDraft } from './ChecklistItems';

type Draft = { name: string; part: BmsPart; work_type: string; items: ItemDraft[]; ncr_on_fail: boolean; gps: GpsRule; min_photos: string };

const empty = (): Draft => ({ name: '', part: 'quality', work_type: '', items: [newItem()], ncr_on_fail: true, gps: 'record', min_photos: '0' });
const toDraft = (c: Checklist): Draft => ({
  name: c.name, part: c.part, work_type: c.work_type || '', items: toItemDrafts(c.items), ncr_on_fail: c.ncr_on_fail, gps: c.gps, min_photos: String(c.min_photos),
});
const body = (d: Draft): ChecklistBody => ({
  name: d.name.trim(), part: d.part, work_type: d.work_type.trim() || null, items: itemsBody(d.items), ncr_on_fail: d.ncr_on_fail, gps: d.gps,
  min_photos: Math.max(0, Math.min(6, Number.parseInt(d.min_photos, 10) || 0)),
});
/** What decides how an inspection is judged: a change here starts a new version. */
const rules = (d: Draft) => JSON.stringify({ ...body(d), work_type: null });

/**
 * Add or change one checklist: its name, part, work type and checks; how photos, GPS and NCRs work folded under More.
 * Read only for people who cannot change BMS settings.
 */
export function ChecklistDrawer({ open, id, canSetup, workTypes, onClose, onSaved }: {
  open: boolean; id: number | null; canSetup: boolean; workTypes: string[]; onClose: () => void; onSaved: (c: Checklist) => void;
}) {
  const loaded = useAsync(() => (open && id ? api.checklist(id) : Promise.resolve(null)), [open, id]);
  const [d, setD] = React.useState<Draft>(empty);
  const [start, setStart] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const listId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const next = id && loaded.data ? toDraft(loaded.data) : empty();
    setD(next);
    setStart(rules(next));
    setErrors({}); setGeneral('');
  }, [open, id, loaded.data]);

  const set = (patch: Partial<Draft>, ...clear: string[]) => { setD((cur) => ({ ...cur, ...patch })); if (clear.length) setErrors((e) => dropErrors(e, ...clear)); };
  const c = id ? loaded.data : null;
  const changesRules = Boolean(c) && rules(d) !== start;

  async function save() {
    setGeneral('');
    const local: Record<string, string> = { ...itemErrors(d.items) };
    if (!d.name.trim()) local.name = 'Write the checklist name';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const out = id ? await api.updateChecklist(id, body(d)) : await api.createChecklist(body(d));
      showSuccess(id ? (out.version > (c?.version ?? 0) ? `Saved as version ${out.version}` : 'Saved') : 'Checklist added');
      onSaved(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  const waiting = Boolean(id) && loaded.loading && !loaded.data;
  const readOnly = !canSetup;
  const moreErr = errors.gps || errors.min_photos || errors.ncr_on_fail;
  const shown = (k: string) => ['name', 'part', 'work_type', 'items', 'gps', 'min_photos', 'ncr_on_fail'].includes(k) || k.startsWith('items.');
  const rest = general || otherErrors(errors, shown);
  const fail = d.part === 'safety' ? 'a safety observation' : 'an NCR';

  return (
    <Drawer open={open} onClose={onClose} title={id ? (readOnly ? 'Checklist' : 'Change checklist') : 'New checklist'} maxWidthClassName="sm:max-w-2xl"
      footer={readOnly ? <div className="flex justify-end"><Btn variant="secondary" onClick={onClose}>Close</Btn></div> : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest ? <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>
            : Object.keys(errors).length > 0 && <p className="mr-auto text-xs font-medium text-[var(--tt-danger)]">Fix the fields marked in red.</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={save} loading={busy} disabled={waiting}>Save</Btn>
        </div>
      )}>
      {waiting ? <TableSkeleton rows={6} columns={1} /> : loaded.error ? <p className="text-sm text-[var(--tt-danger)]">{loaded.error}</p> : (
        <div className="flex flex-col gap-5">
          {c && (
            <div className="rounded-lg border border-line bg-bg-subtle px-3 py-2 text-xs text-fg">
              <span className="font-semibold">Version {c.version}.</span>{' '}
              {changesRules ? `Saving starts version ${c.version + 1}. Inspections already raised keep version ${c.version}.` : 'Saving changed checks starts a new version; inspections already raised keep theirs.'}
            </div>
          )}
          <Field label="Name" required error={errors.name}>
            <input value={d.name} maxLength={120} disabled={readOnly} onChange={(e) => set({ name: e.target.value }, 'name')} aria-label="Checklist name" placeholder="Slab reinforcement" className={inputCls(errors.name)} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Part" error={errors.part}>
              <PickOne<BmsPart> label="Part" value={d.part} disabled={readOnly} onChange={(part) => set({ part })} options={(['quality', 'safety'] as BmsPart[]).map((p) => ({ value: p, label: PART_LABEL[p] }))} />
            </Field>
            <Field label="Work type" error={errors.work_type} hint="e.g. Concrete, Brickwork">
              <input list={listId} value={d.work_type} maxLength={60} disabled={readOnly} onChange={(e) => set({ work_type: e.target.value })} aria-label="Work type" className={inputCls(errors.work_type)} />
              <datalist id={listId}>{workTypes.map((w) => <option key={w} value={w} />)}</datalist>
            </Field>
          </div>

          <Field label="Checks" required>
            <ChecklistItems items={d.items} readOnly={readOnly} errors={errors} onChange={(items) => set({ items }, 'items')} />
          </Field>

          <More open={Boolean(moreErr)}>
            <SwitchRow label={`Raise ${fail} for each Not OK`} hint={`Each Not OK check becomes ${fail} for the contractor, with its photos.`} checked={d.ncr_on_fail} disabled={readOnly} onChange={(ncr_on_fail) => set({ ncr_on_fail })} />
            <Field label="Location (GPS)" error={errors.gps}>
              <Choice<GpsRule> ariaLabel="Location" value={d.gps} error={errors.gps} onChange={(gps) => !readOnly && set({ gps }, 'gps')}
                options={[{ value: 'record', label: 'Record when available' }, { value: 'required', label: 'Required on site' }]} />
              <p className="mt-1 text-[11px] text-fg-muted">{d.gps === 'required' ? 'The inspector must be on site with location on to submit.' : 'Saved when the phone gives it. Never stops anyone.'}</p>
            </Field>
            <Field label="Fewest photos in all" error={errors.min_photos} hint="0 to 6. Counts every photo of the inspection.">
              <input type="number" min={0} max={6} step={1} value={d.min_photos} disabled={readOnly} onChange={(e) => set({ min_photos: e.target.value }, 'min_photos')} aria-label="Fewest photos" className={`${inputCls(errors.min_photos)} sm:max-w-[8rem]`} />
            </Field>
          </More>
        </div>
      )}
    </Drawer>
  );
}
