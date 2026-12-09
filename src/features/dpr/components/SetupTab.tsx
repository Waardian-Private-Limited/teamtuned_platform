'use client';

import React from 'react';
import { Save } from 'lucide-react';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { Chip } from '@/components/ui/FormControls';
import { Switch } from '@/components/ui/Switch';
import { Btn, Card } from '@/features/performance/components/ui';
import { fromDrafts, LocationsEditor, toDrafts, type DraftLocation } from '@/features/site-layout/components/LocationsEditor';
import * as api from '../api/dpr.api';
import type { Person, Role, Setup, Site } from '../api/dpr.api';
import { DAYS, NumBox, PeoplePicker, ROLE_LABEL } from './parts';

const ROLES: Role[] = ['reporter', 'reviewer', 'equipment_owner', 'material_owner', 'billing_reporter'];

/** Where the site's work happens (towers and other areas with their levels), the concrete totals, report days, and who does what. */
export function SetupTab({ siteId, initial, onSaved }: { siteId: number; initial: { site: Site; setup: Setup; access: { plan: boolean } }; onSaved: () => void }) {
  const s = initial.setup;
  const edit = initial.access.plan;
  const [locations, setLocations] = React.useState<DraftLocation[]>(toDrafts(s.locations));
  const [totals, setTotals] = React.useState({ total: s.total_concrete_m3 || null, opening: s.opening_concrete_m3 || null });
  const [days, setDays] = React.useState(s.report_days);
  const [billing, setBilling] = React.useState(s.billing_enabled);
  const [people, setPeople] = React.useState<Record<Role, Person[]>>(s.people);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);

  const toggleDay = (i: number) => setDays((d) => d.split('').map((c, j) => (j === i ? (c === '1' ? '0' : '1') : c)).join(''));

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      await api.saveSetup(siteId, {
        // The layout is shared with Quality & Safety: pours / zones go back as they are.
        locations: fromDrafts(locations),
        total_concrete_m3: totals.total ?? 0, opening_concrete_m3: totals.opening ?? 0, report_days: days, billing_enabled: billing,
        people: Object.fromEntries(ROLES.map((r) => [r, people[r].map((p) => p.employee_id)])) as Record<Role, number[]>,
      });
      showSuccess(s.ready ? 'Site saved' : 'Site set up. Plan the month next.');
      onSaved();
    } catch (e) { const f = fieldErrorsOf(e); setErrors(f.fields); showError(f.general || 'Check the highlighted fields'); } finally { setSaving(false); }
  };

  return (
    <div className="space-y-3 pb-20 sm:space-y-4">
      <LocationsEditor value={locations} onChange={setLocations} errors={errors} disabled={!edit} generateLevels={api.levels}
        note="towers and other areas; levels become milestones. Shared with Quality & Safety." />

      <div className="grid gap-3 sm:gap-4 lg:grid-cols-2">
        <Card title="Concrete for the project">
          <div className="flex flex-wrap gap-4">
            <label className="text-xs font-semibold text-fg">Total (m³)<NumBox wide value={totals.total} onChange={(v) => setTotals({ ...totals, total: v })} ariaLabel="Total concrete" error={errors.total_concrete_m3} disabled={!edit} step={0.5} /></label>
            <label className="text-xs font-semibold text-fg">Poured before DPR (m³)<NumBox wide value={totals.opening} onChange={(v) => setTotals({ ...totals, opening: v })} ariaLabel="Poured before" error={errors.opening_concrete_m3} disabled={!edit} step={0.5} /></label>
          </div>
        </Card>
        <Card title="Reports">
          <p className="text-xs font-semibold text-fg">Report days</p>
          <div className="flex flex-wrap gap-1.5">{DAYS.map((d, i) => <Chip key={d} active={days[i] === '1'} disabled={!edit} onClick={() => toggleDay(i)}>{d}</Chip>)}</div>
          {errors.report_days && <p className="text-xs text-[var(--tt-danger)]">{errors.report_days}</p>}
          <div className="flex items-center justify-between gap-3 pt-1">
            <div><p className="text-xs font-semibold text-fg">Billing report</p><p className="text-[11px] text-fg-muted">Bill targets, steel and concrete reconciliation, checklist, documents, vendors.</p></div>
            <Switch checked={billing} onChange={setBilling} disabled={!edit} label="Billing report" />
          </div>
        </Card>
      </div>

      <Card title="People" note="named per site">
        <div className="grid gap-4 md:grid-cols-2">
          {ROLES.filter((r) => r !== 'billing_reporter' || billing).map((r) => (
            <div key={r} className="space-y-1.5">
              <p className="text-xs font-semibold text-fg">{ROLE_LABEL[r]}</p>
              <PeoplePicker value={people[r]} onChange={(v) => setPeople({ ...people, [r]: v })} disabled={!edit} />
            </div>
          ))}
        </div>
        {errors.people && <p className="text-xs text-[var(--tt-danger)]">{errors.people}</p>}
        <p className="text-[11px] text-fg-muted">Reporters fill the daily report (any one of them). Reviewers see the site and hear when a day was missed. Equipment and material owners get breakdowns and material requests as actions in the site&apos;s monthly MOM meeting.</p>
      </Card>

      {edit && (
        <div className="sticky bottom-0 z-20 -mx-1 flex justify-end border-t border-line bg-bg/95 px-1 py-2.5 backdrop-blur">
          <Btn icon={Save} loading={saving} onClick={save}>{s.ready ? 'Save' : 'Set up site'}</Btn>
        </div>
      )}
    </div>
  );
}
