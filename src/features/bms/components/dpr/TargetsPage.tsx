'use client';

import React from 'react';
import { PenLine, Plus, Save } from 'lucide-react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { formatMonth, orgMonth, useOrgTimezone } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, PageHead } from '@/features/performance/components/ui';
import * as api from '../../api/dpr.api';
import type { DprTarget, DprTargetsResult, TargetBody } from '../../api/dpr.api';
import { SitePicker, useUrlState } from '../commercial/parts';
import { otherErrors } from '../ui';
import { emptyLine, LineRow, lineKey, type LineDraft } from './lines';
import { MonthPicker, TargetsTable, useDprSites, useFirstSite } from './parts';

/** A saved target as a row to edit: a BOQ item, a stage, or (both ids null) other work by name. */
function toRow(t: DprTarget): LineDraft {
  const boq = t.boq_item_id || null;
  const stage = boq ? null : t.stage_id || null;
  return {
    key: lineKey(), location_id: t.location_id, level: t.level || null, zone: null,
    kind: boq ? 'boq' : stage ? 'stage' : 'activity',
    boq_item_id: boq, stage_id: stage, activity: boq || stage ? null : t.activity,
    quantity: String(t.quantity), unit: boq ? null : t.unit, note: '',
  };
}

const toBody = (l: LineDraft): TargetBody => ({
  location_id: l.location_id || '', level: l.level || null,
  stage_id: l.kind === 'stage' ? l.stage_id : null, boq_item_id: l.kind === 'boq' ? l.boq_item_id : null, activity: l.kind === 'activity' ? l.activity : null,
  quantity: Number(l.quantity), unit: l.kind === 'boq' ? null : l.unit,
});

function check(rows: LineDraft[]): Record<string, string> {
  const e: Record<string, string> = {};
  rows.forEach((l, i) => {
    const at = (f: string) => `targets.${i}.${f}`;
    if (!l.location_id) e[at('location_id')] = 'Pick the tower or area';
    if (l.kind === 'stage' && !l.stage_id) e[at('stage_id')] = 'Pick the work';
    if (l.kind === 'boq' && !l.boq_item_id) e[at('boq_item_id')] = 'Pick the BOQ item';
    if (l.kind === 'activity' && !l.activity) e[at('activity')] = 'Pick the work';
    const q = Number(l.quantity);
    if (l.quantity.trim() === '' || !Number.isFinite(q) || q <= 0) e[at('quantity')] = 'How much';
  });
  return e;
}

function Editor({ data, siteId, onSaved, onCancel }: { data: DprTargetsResult; siteId: number; onSaved: (r: DprTargetsResult) => void; onCancel: () => void }) {
  const [rows, setRows] = React.useState<LineDraft[]>(() => data.targets.map(toRow));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const activities = React.useMemo(() => Array.from(new Set(data.targets.filter((t) => !t.stage_id && !t.boq_item_id).map((t) => t.activity))), [data.targets]);
  const [extra, setExtra] = React.useState<string[]>([]);
  const settings = useAsync(() => api.settings(), []);
  React.useEffect(() => { if (settings.data) setExtra(settings.data.settings.activities); }, [settings.data]);
  const allActivities = Array.from(new Set([...extra, ...activities]));

  async function save() {
    setGeneral('');
    const e = check(rows);
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.saveTargets({ site_id: siteId, month: data.month, targets: rows.map(toBody) });
      showSuccess('Targets saved');
      onSaved(out);
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }
  const rest = general || otherErrors(errors, (k) => /^targets\.\d+\.\w+$/.test(k));

  return (
    <Card title={`Targets of ${formatMonth(data.month)}`} note="Each target counts the work lines of the same tower, the same level (or any level when none is picked) and the same work"
      right={<Btn size="sm" variant="secondary" icon={Plus} disabled={!data.picks.places.length} onClick={() => setRows([...rows, emptyLine(data.picks, allActivities)])}>Add target</Btn>}>
      {rows.length ? (
        <ul className="space-y-2">
          {rows.map((l, i) => (
            <LineRow key={l.key} n={i + 1} line={l} picks={data.picks} activities={allActivities} units={data.units} errors={errors} at={(f) => `targets.${i}.${f}`} zone={false} note={false}
              onChange={(p) => { setRows(rows.map((x, j) => (j === i ? { ...x, ...p } : x))); setErrors((e) => Object.fromEntries(Object.entries(e).filter(([k]) => !k.startsWith(`targets.${i}.`)))); }}
              onRemove={() => { setRows(rows.filter((_, j) => j !== i)); setErrors({}); }} />
          ))}
        </ul>
      ) : <p className="text-xs text-fg-muted">No targets. Saving with none clears the month.</p>}
      {!data.picks.places.length && <p className="text-xs text-fg-muted">This site has no towers or areas yet. Add them in BMS settings › Site setup.</p>}
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
        {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
        <Btn variant="secondary" onClick={onCancel}>Cancel</Btn>
        <Btn icon={Save} loading={busy} onClick={() => void save()}>Save targets</Btn>
      </div>
    </Card>
  );
}

/** Month targets of a site: how much of each work, done so far and %. Setup and DPR approvers change them. */
export function TargetsPage() {
  const tz = useOrgTimezone();
  const [url, setUrl] = useUrlState(['site', 'month']);
  const siteId = Number(url.site) || null;
  const month = url.month && /^\d{4}-\d{2}$/.test(url.month) ? url.month : orgMonth(tz);
  const { sites, loading: sitesLoading, error: sitesError } = useDprSites();
  useFirstSite(sites, siteId, (id) => setUrl({ site: id }));
  const t = useAsync(() => (siteId ? api.targets(siteId, month) : Promise.resolve(null)), [siteId, month]);
  const [editing, setEditing] = React.useState(false);
  React.useEffect(() => setEditing(false), [siteId, month]);
  const data = t.data && t.data.month === month ? t.data : null;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Targets" subtitle="Month targets per tower, level and work"
        actions={data?.can.edit && !editing ? <Btn icon={PenLine} onClick={() => setEditing(true)} className="h-10 px-4">Edit targets</Btn> : undefined}>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0 lg:max-w-xl"><SitePicker sites={sites} value={siteId} loading={sitesLoading} onChange={(id) => setUrl({ site: id })} /></div>
          <MonthPicker value={month} onChange={(m) => setUrl({ month: m === orgMonth(tz) ? null : m })} />
        </div>
      </PageHead>

      {(sitesError || t.error) && <p className="text-sm text-[var(--tt-danger)]">{sitesError || t.error}</p>}

      {!sitesLoading && !sites.length ? (
        <div className="rounded-xl border border-line bg-surface"><EmptyState compact title="No sites on the daily report" description="Put a site on it in BMS settings › Daily report." /></div>
      ) : !data ? (
        <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={5} columns={5} /></div>
      ) : editing && siteId ? (
        <Editor key={`${siteId}-${month}`} data={data} siteId={siteId} onCancel={() => setEditing(false)} onSaved={(out) => { t.setData(out); setEditing(false); }} />
      ) : (
        <Card title={`Targets of ${formatMonth(data.month)}`} note="Done counts sent and approved reports up to today">
          <TargetsTable targets={data.targets} showToday={false} />
        </Card>
      )}
    </div>
  );
}
