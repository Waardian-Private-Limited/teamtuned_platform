'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Drawer } from '@/components/ui/Drawer';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls } from '@/features/quality-safety/components/parts';
import { useStepPlace } from '@/features/quality-safety/hooks/useStepPlace';
import * as api from '../../api/inspections.api';
import type { Board, BoardStage, InspectionDetail } from '../../api/inspections.api';
import { dropErrors, fromLocalInput, More, otherErrors, PickOne } from '../ui';
import { type Inspector, InspectorField, inspectorId, startInspector, useMyEmployeeId } from './InspectorField';

/** Where to start: from a board cell, everything but the contractor and inspector is known. */
export interface RaisePreset { siteId: number; locationId: string; level: string | null; stageId?: number; zone?: string | null }

/** Stages of the place that can be raised now, and for a pour stage its pours that can. */
function raisable(board: Board | null) {
  const out: { stage: BoardStage; workflow: string; pours: string[] | null }[] = [];
  const blocked: { name: string; why: string }[] = [];
  for (const w of board?.workflows || []) {
    for (const s of w.stages) {
      if (s.pours) {
        const free = s.pours.filter((p) => p.state === 'can_raise').map((p) => p.zone);
        if (free.length) out.push({ stage: s, workflow: w.name, pours: free });
        else { const b = s.pours.find((p) => p.state === 'blocked'); if (b?.message) blocked.push({ name: s.name, why: b.message }); }
      } else if (s.state === 'can_raise') out.push({ stage: s, workflow: w.name, pours: null });
      else if (s.state === 'blocked' && s.message) blocked.push({ name: s.name, why: s.message });
    }
  }
  return { out, blocked };
}

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);

/**
 * Raise an inspection: site, tower or area, level, the stage (only those that can be raised there now), the pour of a
 * pour stage, the contractor and who inspects (me by default, or one person picked from the site). "Ready for checking at" and a note under More.
 */
export function RaiseInspectionDrawer({ open, preset, defaultSiteId, onClose, onDone }: {
  open: boolean; preset?: RaisePreset | null; defaultSiteId?: number | null; onClose: () => void; onDone: (d: InspectionDetail) => void;
}) {
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [stageId, setStageId] = React.useState<number | null>(null);
  const [zone, setZone] = React.useState<string | null>(null);
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const meId = useMyEmployeeId();
  const [inspector, setInspector] = React.useState<Inspector>(() => startInspector(meId));
  const [readyAt, setReadyAt] = React.useState('');
  const [note, setNote] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [clientUuid, setClientUuid] = React.useState<string | undefined>();
  const place = useStepPlace({ active: open });

  React.useEffect(() => {
    if (!open) return;
    setSiteId(preset?.siteId ?? defaultSiteId ?? null);
    setLocationId(preset?.locationId ?? null);
    setLevel(preset?.level ?? null);
    setStageId(preset?.stageId ?? null);
    setZone(preset?.zone ?? null);
    setPartyId(null); setInspector(startInspector(meId)); setReadyAt(''); setNote('');
    setErrors({}); setGeneral(''); setClientUuid(uuid());
  }, [open, preset, defaultSiteId, meId]);

  const meta = useAsync(() => api.meta(siteId), [siteId], open);
  const sites = meta.data?.sites || [];
  React.useEffect(() => { if (open && !siteId && sites.length === 1) setSiteId(sites[0].id); }, [open, siteId, sites]);
  const locations = (siteId && meta.data?.site?.id === siteId ? meta.data.layout.locations : []) || [];
  const loc = locations.find((l) => l.id === locationId) || null;
  React.useEffect(() => { if (open && !locationId && locations.length === 1) setLocationId(locations[0].id); }, [open, locationId, locations]);
  const needsLevel = Boolean(loc?.levels.length);
  const placeReady = Boolean(siteId && loc && (!needsLevel || level));
  const board = useAsync(() => api.board({ site_id: siteId!, location_id: locationId!, level }), [siteId, locationId, level], open && placeReady);
  const { out: stages, blocked } = raisable(placeReady ? board.data : null);
  const picked = stages.find((s) => s.stage.id === stageId) || null;
  // Why the stage list is empty: no work switched on for the site, none for this tower, or all of it waits / is done.
  const siteFlows = meta.data?.site?.id === siteId ? meta.data.workflows : [];
  const noWork = !siteFlows.length ? 'No work is switched on for this site. Turn it on in BMS settings › Site setup › Work & approvals.'
    : !board.data?.workflows.length ? 'No work is switched on for this tower or area. Change it in BMS settings › Site setup › Work & approvals.'
      : blocked.length ? 'Nothing can be raised here right now. See why under "Not yet".' : 'Every stage here is raised or approved.';
  React.useEffect(() => { if (picked?.pours && zone && !picked.pours.includes(zone)) setZone(null); }, [picked, zone]);

  const clear = (...keys: string[]) => setErrors((e) => dropErrors(e, ...keys));
  const pickSite = (v: number) => { setSiteId(v); setLocationId(null); setLevel(null); setStageId(null); setZone(null); setPartyId(null); setInspector((v) => (v.mode === 'pick' ? { mode: 'pick', person: null } : v)); clear('site_id', 'location_id', 'level', 'stage_id', 'zone', 'assigned_to'); };
  const pickLoc = (v: string) => { setLocationId(v); setLevel(null); setStageId(null); setZone(null); clear('location_id', 'level', 'stage_id', 'zone'); };
  const pickLevel = (v: string) => { setLevel(v); setStageId(null); setZone(null); clear('level', 'stage_id', 'zone'); };

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    if (!siteId) e.site_id = 'Pick the site';
    else if (!loc) e.location_id = 'Pick the tower or area';
    else if (needsLevel && !level) e.level = 'Pick the level';
    else if (!picked) e.stage_id = 'Pick the stage of work';
    else if (picked.pours && !zone) e.zone = 'Pick the pour';
    if (!inspectorId(inspector, meId)) e.assigned_to = 'Pick who inspects';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { place: at } = await place.take();
      const out = await api.raise({
        site_id: siteId!, stage_id: picked!.stage.id, location_id: loc!.id, level: needsLevel ? level : null, zone: picked!.pours ? zone : null,
        party_id: partyId, assigned_to: inspectorId(inspector, meId), requested_for: fromLocalInput(readyAt), note: note.trim() || null, client_uuid: clientUuid, ...at,
      });
      showSuccess(`${out.number} raised`);
      onDone(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
      void board.refetch();
    } finally { setBusy(false); }
  }

  const shown = (k: string) => ['site_id', 'location_id', 'level', 'stage_id', 'zone', 'party_id', 'assigned_to', 'requested_for', 'note'].includes(k);
  const rest = general || otherErrors(errors, shown);

  return (
    <Drawer open={open} onClose={onClose} title="Raise inspection" maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={save} loading={busy}>Raise</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        {sites.length !== 1 && (
          <Field label="Site" required error={errors.site_id}>
            {meta.loading && !meta.data ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
              : sites.length ? <PickOne<number> label="Site" value={siteId} error={errors.site_id} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={pickSite} />
                : <p className="text-xs text-fg-muted">No sites assigned to you.</p>}
          </Field>
        )}
        {siteId && (
          <Field label="Tower or area" required error={errors.location_id}>
            {meta.loading && meta.data?.site?.id !== siteId ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
              : locations.length ? <PickOne<string> label="Tower or area" value={locationId} error={errors.location_id} placeholder="Pick the tower or area" options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={pickLoc} />
                : <p className="text-xs text-fg-muted">This site has no towers or areas yet. Add them in BMS settings › Site setup.</p>}
          </Field>
        )}
        {loc && needsLevel && (
          <Field label="Level" required error={errors.level}>
            <PickOne<string> label="Level" value={level} error={errors.level} many={24} placeholder="Pick the level" options={loc.levels.map((l) => ({ value: l, label: l }))} onChange={pickLevel} />
          </Field>
        )}
        {placeReady && (
          <Field label="Stage of work" required error={errors.stage_id}>
            {board.loading && !board.data ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
              : board.error ? <p className="text-xs text-[var(--tt-danger)]">{board.error}</p>
                : stages.length ? (
                  <div className="space-y-3">
                    {[...new Set(stages.map((s) => s.workflow))].map((w) => (
                      <div key={w}>
                        <p className="mb-1.5 text-[11px] font-semibold text-fg-muted">{w}</p>
                        <PickOne<number> label={`${w} stage`} value={stageId} error={errors.stage_id} options={stages.filter((s) => s.workflow === w).map((s) => ({ value: s.stage.id, label: s.stage.name }))}
                          onChange={(v) => { setStageId(v); setZone(null); clear('stage_id', 'zone'); }} />
                      </div>
                    ))}
                  </div>
                ) : <p className="rounded-lg border border-line bg-bg-subtle px-3 py-2 text-xs text-fg">{noWork}</p>}
          </Field>
        )}
        {placeReady && blocked.length > 0 && (
          <More label={`Not yet (${blocked.length})`}>
            <ul className="space-y-1 text-xs">
              {blocked.map((b) => <li key={b.name}><span className="font-semibold text-fg">{b.name}</span><span className="text-fg-muted"> · {b.why}</span></li>)}
            </ul>
          </More>
        )}
        {picked?.pours && (
          <Field label="Pour" required error={errors.zone}>
            <PickOne<string> label="Pour" value={zone} error={errors.zone} options={picked.pours.map((z) => ({ value: z, label: z }))} onChange={(v) => { setZone(v); clear('zone'); }} />
          </Field>
        )}
        {siteId && (
          <>
            <Field label="Contractor" error={errors.party_id} hint={meta.data?.parties.length ? 'Who did the work.' : 'No contractors at this site yet (BMS settings › Parties).'}>
              {(meta.data?.parties.length || 0) > 0 && (
                <PickOne<number> label="Contractor" value={partyId} error={errors.party_id} many={10} placeholder="No contractor"
                  options={meta.data!.parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setPartyId(v === partyId ? null : v); clear('party_id'); }} />
              )}
            </Field>
            <InspectorField siteId={siteId} meId={meId} value={inspector} error={errors.assigned_to} onChange={(v) => { setInspector(v); clear('assigned_to'); }} />
            <More open={Boolean(errors.requested_for || errors.note)}>
              <Field label="Ready for checking at" error={errors.requested_for} hint="When the work will be ready.">
                <input type="datetime-local" value={readyAt} onChange={(e) => { setReadyAt(e.target.value); clear('requested_for'); }} aria-label="Ready for checking at" className={`${inputCls(errors.requested_for)} sm:max-w-xs`} />
              </Field>
              <Field label="Note" error={errors.note}>
                <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" className={areaCls(errors.note)} />
              </Field>
            </More>
          </>
        )}
      </div>
    </Drawer>
  );
}
