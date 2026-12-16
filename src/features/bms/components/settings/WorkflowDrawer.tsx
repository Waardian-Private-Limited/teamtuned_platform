'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Drawer } from '@/components/ui/Drawer';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/setup.api';
import { registerSettings } from '../../api/safety.api';
import type { Checklist, Workflow } from '../../api/setup.api';
import { dropErrors, otherErrors } from '../ui';
import { newStage, StagesEditor, stageErrors, stagesBody, toStageDrafts, type StageDraft, type StageGateOptions } from './StagesEditor';

type Draft = { name: string; work_type: string; stages: StageDraft[] };
const empty = (): Draft => ({ name: '', work_type: '', stages: [newStage()] });

/**
 * Add or change one workflow: its name, work type and stages in order. Changes apply to inspections not yet raised.
 * Read only for people who cannot change BMS settings.
 */
export function WorkflowDrawer({ open, id, canSetup, checklists, workTypes, onClose, onSaved }: {
  open: boolean; id: number | null; canSetup: boolean; checklists: Checklist[]; workTypes: string[]; onClose: () => void; onSaved: (w: Workflow) => void;
}) {
  const loaded = useAsync(() => (open && id ? api.workflow(id) : Promise.resolve(null)), [open, id]);
  // Permit and document types a stage may need (Registers tab).
  const reg = useAsync(() => (open ? registerSettings() : Promise.resolve(null)), [open]);
  const gates: StageGateOptions | null = reg.data ? { permits: reg.data.settings.permit_types, documents: reg.data.settings.document_types } : null;
  const [d, setD] = React.useState<Draft>(empty);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const listId = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const w = id ? loaded.data : null;
    setD(w ? { name: w.name, work_type: w.work_type || '', stages: toStageDrafts(w.stages) } : empty());
    setErrors({}); setGeneral('');
  }, [open, id, loaded.data]);

  async function save() {
    setGeneral('');
    const local = stageErrors(d.stages);
    if (!d.name.trim()) local.name = 'Write the workflow name';
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const body = { name: d.name.trim(), work_type: d.work_type.trim() || null, stages: stagesBody(d.stages) };
      const out = id ? await api.updateWorkflow(id, body) : await api.createWorkflow(body);
      showSuccess(id ? 'Saved' : 'Workflow added');
      onSaved(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  const readOnly = !canSetup;
  const waiting = Boolean(id) && loaded.loading && !loaded.data;
  const shown = (k: string) => ['name', 'work_type', 'stages', 'weights'].includes(k) || k.startsWith('stages.');
  const rest = general || otherErrors(errors, shown);

  return (
    <Drawer open={open} onClose={onClose} title={id ? (readOnly ? 'Workflow' : 'Change workflow') : 'New workflow'} maxWidthClassName="sm:max-w-2xl"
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
          {id && <p className="rounded-lg border border-line bg-bg-subtle px-3 py-2 text-xs text-fg">Changes apply to inspections raised from now on. A stage that inspections use is kept on them when you remove it.</p>}
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Name" required error={errors.name}>
              <input value={d.name} maxLength={120} disabled={readOnly} onChange={(e) => { setD({ ...d, name: e.target.value }); setErrors((x) => dropErrors(x, 'name')); }} aria-label="Workflow name" placeholder="Slab cycle" className={inputCls(errors.name)} />
            </Field>
            <Field label="Work type" error={errors.work_type} hint="e.g. Concrete, Brickwork">
              <input list={listId} value={d.work_type} maxLength={60} disabled={readOnly} onChange={(e) => setD({ ...d, work_type: e.target.value })} aria-label="Work type" className={inputCls(errors.work_type)} />
              <datalist id={listId}>{workTypes.map((w) => <option key={w} value={w} />)}</datalist>
            </Field>
          </div>
          {!checklists.length && <p className="text-xs font-medium text-[var(--tt-danger)]">Add checklists first: every stage uses one.</p>}
          <Field label="Stages, in order" required>
            <StagesEditor stages={d.stages} checklists={checklists} errors={errors} readOnly={readOnly} gates={gates}
              onChange={(stages) => { setD({ ...d, stages }); setErrors((x) => dropErrors(x, 'stages', 'weights')); }} />
          </Field>
        </div>
      )}
    </Drawer>
  );
}
