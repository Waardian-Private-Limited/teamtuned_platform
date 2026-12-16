'use client';

import React from 'react';
import { Save } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import * as api from '../../api/setup.api';
import type { SiteSetup } from '../../api/setup.api';
import { Chips, dropErrors, otherErrors } from '../ui';
import { InspectionLevels, levelErrors, levelsBody, toLevelDrafts, type LevelDraft } from './InspectionLevels';

/** Per workflow: on at the site, and where (null = every tower and area). */
type On = Record<number, { on: boolean; locations: string[] }>;

const onOf = (s: SiteSetup): On => Object.fromEntries(s.available.map((w) => {
  const row = s.workflows.find((x) => x.workflow_id === w.id);
  return [w.id, { on: Boolean(row), locations: row?.location_ids || [] }];
}));

/**
 * One site's inspection setup: which workflows it uses (optionally only some towers / areas), and the levels that
 * approve its inspections. Read only for people who cannot change BMS settings.
 */
export function SiteWorkSetup({ siteId }: { siteId: number }) {
  const { data, loading, error, setData } = useAsync(() => api.siteSetup(siteId), [siteId]);
  const [on, setOn] = React.useState<On>({});
  const [levels, setLevels] = React.useState<LevelDraft[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [baseline, setBaseline] = React.useState('');

  React.useEffect(() => {
    if (!data) return;
    const o = onOf(data);
    const l = toLevelDrafts(data.approvals.levels);
    setOn(o); setLevels(l); setErrors({}); setGeneral('');
    setBaseline(JSON.stringify([o, levelsBody(l)]));
  }, [data]);

  if (loading && !data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={4} columns={3} /></div>;
  if (error || !data) return <p className="text-sm text-[var(--tt-danger)]">{error || 'Could not load the site'}</p>;

  const readOnly = !data.can.setup;
  const used = data.available.filter((w) => on[w.id]?.on);
  const dirty = JSON.stringify([on, levelsBody(levels)]) !== baseline;
  const setFlow = (id: number, patch: Partial<On[number]>) => { setOn((cur) => ({ ...cur, [id]: { ...cur[id], ...patch } })); setErrors((e) => dropErrors(e, 'workflows')); };

  async function save() {
    setGeneral('');
    const local = levelErrors(levels);
    setErrors(local);
    if (Object.keys(local).length) return;
    setBusy(true);
    try {
      const workflows = used.map((w) => ({ workflow_id: w.id, location_ids: on[w.id].locations.length ? on[w.id].locations : null }));
      setData(await api.saveSiteSetup(siteId, { workflows, approvals: { levels: levelsBody(levels) } }));
      showSuccess('Site saved');
    } catch (e) {
      const f = fieldErrorsOf(e);
      // Workflow errors come by their place in what was sent: show them on that workflow.
      const fields = Object.fromEntries(Object.entries(f.fields).map(([k, v]) => {
        const m = /^workflows\.(\d+)\.(.+)$/.exec(k);
        return m && used[Number(m[1])] ? [`workflows.${used[Number(m[1])].id}.${m[2]}`, v] : [k, v];
      }));
      setErrors(fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  const rest = general || otherErrors(errors, (k) => k.startsWith('workflows.') || k.startsWith('approvals.'));

  return (
    <div className="flex flex-col gap-3">
      <Card title="Work done at this site" note="switch on each workflow the site uses">
        {!data.available.length ? (
          <p className="text-xs text-fg-muted">No workflows yet. Add them in the Workflows tab (or use the usual ones there).</p>
        ) : (
          <ul className="divide-y divide-line/60">
            {data.available.map((w) => {
              const row = on[w.id] || { on: false, locations: [] };
              const err = errors[`workflows.${w.id}.workflow_id`] || errors[`workflows.${w.id}.location_ids`];
              return (
                <li key={w.id} className="space-y-2 py-3">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-fg">{w.name}{w.work_type ? <span className="font-normal text-fg-muted"> · {w.work_type}</span> : null}</p>
                      <p className="truncate text-[11px] text-fg-muted">{w.stages.filter((s) => s.status !== 'removed').map((s) => s.name).join(' › ')}</p>
                    </div>
                    <Switch label={`Use ${w.name} at this site`} checked={row.on} disabled={readOnly} onChange={(v) => setFlow(w.id, { on: v })} />
                  </div>
                  {row.on && data.locations.length > 0 && (
                    <div className={cx('rounded-lg bg-bg-subtle p-2.5')}>
                      <p className="mb-1.5 text-[11px] font-semibold text-fg">Only these towers <span className="font-normal text-fg-muted">· none picked: every tower and area</span></p>
                      <Chips<string> label={`${w.name} towers`} value={row.locations} disabled={readOnly} error={err}
                        options={data.locations.map((l) => ({ value: l.id, label: l.name }))} onChange={(locations) => setFlow(w.id, { locations })} />
                    </div>
                  )}
                  {err && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{err}</p>}
                </li>
              );
            })}
          </ul>
        )}
      </Card>

      <Card title="Approval levels" note="who approves an inspection at this site, in order">
        <InspectionLevels siteId={siteId} levels={levels} roles={data.roles} workflows={used} errors={errors} readOnly={readOnly}
          onChange={(v) => { setLevels(v); setErrors((e) => dropErrors(e, 'approvals')); }} />
      </Card>

      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest ? <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>
            : Object.keys(errors).length > 0 && <p className="mr-auto text-xs font-medium text-[var(--tt-danger)]">Fix the fields marked in red.</p>}
          {dirty && <Btn variant="secondary" disabled={busy} onClick={() => setData({ ...data })}>Discard changes</Btn>}
          <Btn icon={Save} loading={busy} disabled={!dirty} onClick={save}>Save site</Btn>
        </div>
      )}
    </div>
  );
}
