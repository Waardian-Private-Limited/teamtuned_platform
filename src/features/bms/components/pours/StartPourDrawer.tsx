'use client';

import React from 'react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { areaCls, Field, inputCls } from '@/features/quality-safety/components/parts';
import { getLayout, zonesFor } from '@/features/site-layout/api/siteLayout.api';
import * as api from '../../api/concrete.api';
import type { PourDetail, ReadyPlace } from '../../api/concrete.api';
import { dropErrors, fromLocalInput, More, otherErrors, PickOne, toLocalInput } from '../ui';
import { StepDrawer } from './parts';

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);
type Place = { location_id: string; level?: string | null; zone?: string | null };
const samePlace = (a: Place, b: Place) => a.location_id === b.location_id && (a.level ?? null) === (b.level ?? null) && (a.zone ?? null) === (b.zone ?? null);
const placeKey = (p: Place) => `${p.location_id}|${p.level ?? ''}|${p.zone ?? ''}`;
const placeLabel = (p: ReadyPlace) => [p.location_name, p.level, p.zone].filter(Boolean).join(' · ');
const NOTHING_READY = 'Nothing is ready to pour. A pour can start once its pour card is approved (Inspections).';
const NOT_READY_HERE = 'Waiting for Pour card to be approved here. A pour can start once its pour card is approved (Inspections).';

function Reason({ text }: { text: string }) {
  return <p role="status" className="rounded-lg border border-line bg-bg-subtle p-4 text-sm font-medium text-fg">{text}</p>;
}

const FIELDS = ['site_id', 'location_id', 'level', 'zone', 'grade', 'planned_m3', 'supplier_party_id', 'party_id', 'started_at', 'pump', 'note'];

/**
 * Start a pour: site, then where. "Ready to pour" lists the places whose pour card is approved and that have no pour yet
 * (GET /bms/pours/ready); towers with no pour-card stage keep the free tower, level and pour pickers. Nothing else is
 * offered. Then grade, planned m³, supplier and contractor, start time (now); pump and note under More.
 * `preset` (optional) opens on one place; if that place is not ready the reason shows instead of the form.
 */
export function StartPourDrawer({ open, defaultSiteId, preset, onClose, onDone }: {
  open: boolean; defaultSiteId?: number | null; preset?: Place | null; onClose: () => void; onDone: (d: PourDetail) => void;
}) {
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [zone, setZone] = React.useState<string | null>(null);
  const [grade, setGrade] = React.useState<string | null>(null);
  const [planned, setPlanned] = React.useState('');
  const [supplierId, setSupplierId] = React.useState<number | null>(null);
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [startedAt, setStartedAt] = React.useState('');
  const [pump, setPump] = React.useState('');
  const [note, setNote] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [clientUuid, setClientUuid] = React.useState<string | undefined>();
  const [usePreset, setUsePreset] = React.useState(false);
  const [openSeq, setOpenSeq] = React.useState(0);

  React.useEffect(() => {
    if (!open) return;
    setSiteId(defaultSiteId ?? null); setUsePreset(Boolean(preset)); setOpenSeq((n) => n + 1);
    setLocationId(preset?.location_id ?? null); setLevel(preset?.level ?? null); setZone(preset?.zone ?? null); setGrade(null); setPlanned('');
    setSupplierId(null); setPartyId(null); setStartedAt(toLocalInput(new Date())); setPump(''); setNote('');
    setErrors({}); setGeneral(''); setClientUuid(uuid());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultSiteId]);

  const meta = useAsync(() => api.meta(siteId), [siteId], open);
  const sites = meta.data?.sites || [];
  React.useEffect(() => { if (open && !siteId && sites.length === 1) setSiteId(sites[0].id); }, [open, siteId, sites]);
  // Fresh on every open (readiness changes as pour cards get approved); tagged so an older answer is never used.
  const readyTag = `${siteId}:${openSeq}`;
  const ready = useAsync(() => api.ready(siteId!).then((d) => ({ ...d, tag: readyTag })), [readyTag], open && Boolean(siteId));
  const readyData = siteId && !ready.loading && !ready.error && ready.data?.tag === readyTag ? ready.data : null;
  const items = React.useMemo(() => readyData?.items || [], [readyData]);
  const openIds = React.useMemo(() => readyData?.open || [], [readyData]);
  const layout = useAsync(() => getLayout(siteId!), [siteId], open && Boolean(siteId) && openIds.length > 0);
  const layoutReady = Boolean(siteId && layout.data?.site.id === siteId);
  const openLocs = React.useMemo(() => (layoutReady ? layout.data!.layout.locations || [] : []).filter((l) => openIds.includes(l.id)), [layoutReady, layout.data, openIds]);
  /** Free choice: a tower with no pour-card stage. Otherwise the place must be one of the ready tiles. */
  const isFree = locationId !== null && openIds.includes(locationId);
  const loc = isFree ? openLocs.find((l) => l.id === locationId) || null : null;
  const tile = !isFree && locationId ? items.find((i) => samePlace(i, { location_id: locationId, level, zone })) || null : null;
  const needsLevel = Boolean(loc?.levels.length);
  const zones = loc && (!needsLevel || level) ? zonesFor(loc, level) : [];
  const presetBlocked = Boolean(usePreset && preset && readyData && !openIds.includes(preset.location_id) && !items.some((i) => samePlace(i, preset)));
  const nothing = Boolean(readyData && !items.length && (!openIds.length || (layoutReady && !openLocs.length)));
  const blocked = Boolean(siteId) && (!readyData || nothing || presetBlocked);
  React.useEffect(() => {
    if (!open || locationId || !readyData) return;
    if (items.length === 1 && !openIds.length) { setLocationId(items[0].location_id); setLevel(items[0].level); setZone(items[0].zone); }
    else if (!items.length && openLocs.length === 1) setLocationId(openLocs[0].id);
  }, [open, locationId, readyData, items, openIds, openLocs]);
  const grades = meta.data?.settings.grades || [];
  const suppliers = meta.data?.suppliers || [];
  const siteMix = meta.data?.settings.site_mix !== false;
  const contractors = meta.data?.contractors || [];

  const clear = (...keys: string[]) => setErrors((e) => dropErrors(e, ...keys));
  const pickSite = (v: number) => { setSiteId(v); setUsePreset(false); setLocationId(null); setLevel(null); setZone(null); setSupplierId(null); setPartyId(null); clear('site_id', 'location_id', 'level', 'zone'); };
  const pickTile = (i: ReadyPlace) => { setLocationId(i.location_id); setLevel(i.level); setZone(i.zone); clear('location_id', 'level', 'zone'); };
  const pickLoc = (v: string) => { setLocationId(v); setLevel(null); setZone(null); clear('location_id', 'level', 'zone'); };

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    if (blocked) return;
    if (!siteId) e.site_id = 'Pick the site';
    else if (!isFree && !tile) e.location_id = items.length ? 'Pick where you are pouring' : 'Pick the tower or area';
    else if (isFree && !loc) e.location_id = 'Pick the tower or area';
    else if (needsLevel && !level) e.level = 'Pick the level';
    else if (zones.length && !zone) e.zone = 'Pick the pour';
    if (!grade) e.grade = 'Pick the grade';
    const qty = planned.trim() === '' ? null : Number(planned);
    if (qty !== null && !(qty > 0)) e.planned_m3 = 'm³, like 45';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.start({
        site_id: siteId!, location_id: locationId!, grade: grade!,
        level: isFree ? (needsLevel ? level : null) : tile!.level, zone: isFree ? (zones.length ? zone : null) : tile!.zone,
        planned_m3: qty, supplier_party_id: supplierId, party_id: partyId, started_at: fromLocalInput(startedAt),
        pump: pump.trim() || null, note: note.trim() || null, client_uuid: clientUuid,
      });
      showSuccess(`${out.number} started`);
      onDone(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  const shown = (k: string) => FIELDS.includes(k) && !(k === 'site_id' && sites.length === 1) && !(k === 'location_id' && !siteId)
    && !(k === 'level' && !needsLevel) && !(k === 'zone' && !zones.length);
  const rest = general || otherErrors(errors, shown);
  const locErrOnFree = isFree || !items.length;
  const showFree = openIds.length > 0 && !(layoutReady && !openLocs.length && items.length > 0);
  const skeleton = <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />;
  const toggle = (cur: number | null, v: number) => (cur === v ? null : v);

  return (
    <StepDrawer open={open} title="Start a pour" onClose={onClose} busy={busy} cta="Start pour" onSubmit={() => void save()} general={rest} disabled={blocked}>
      {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
      {sites.length !== 1 && (
        <Field label="Site" required error={errors.site_id}>
          {meta.loading && !meta.data ? skeleton
            : sites.length ? <PickOne<number> label="Site" value={siteId} error={errors.site_id} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={pickSite} />
              : <p className="text-xs text-fg-muted">No sites assigned to you.</p>}
        </Field>
      )}
      {siteId && (ready.error ? <p className="text-sm text-[var(--tt-danger)]">{ready.error}</p>
        : !readyData ? <Field label="Ready to pour">{skeleton}</Field>
          : presetBlocked ? <Reason text={NOT_READY_HERE} />
            : nothing ? <Reason text={NOTHING_READY} />
              : null)}
      {readyData && !nothing && !presetBlocked && items.length > 0 && (
        <Field label="Ready to pour" required error={locErrOnFree ? undefined : errors.location_id}>
          <div role="radiogroup" aria-label="Ready to pour" className="grid gap-2 sm:grid-cols-2">
            {items.map((i) => {
              const on = !isFree && tile !== null && samePlace(tile, i);
              return (
                <button key={placeKey(i)} type="button" role="radio" aria-checked={on} onClick={() => pickTile(i)}
                  className={cx('flex min-h-12 items-center rounded-lg border px-3 py-2 text-left text-sm font-semibold transition-colors',
                    on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : !locErrOnFree && errors.location_id ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle')}>
                  {placeLabel(i)}
                </button>
              );
            })}
          </div>
        </Field>
      )}
      {readyData && !nothing && !presetBlocked && showFree && (
        <Field label={items.length ? 'Other tower or area' : 'Tower or area'} required error={locErrOnFree ? errors.location_id : undefined}
          hint={items.length ? 'No pour card here: any level and pour can start.' : undefined}>
          {!layoutReady && !layout.error ? skeleton
            : layout.error ? <p className="text-xs text-[var(--tt-danger)]">{layout.error}</p>
              : <PickOne<string> label="Tower or area" value={isFree ? locationId : null} error={locErrOnFree ? errors.location_id : undefined} placeholder="Pick the tower or area" options={openLocs.map((l) => ({ value: l.id, label: l.name }))} onChange={pickLoc} />}
        </Field>
      )}
      {!presetBlocked && loc && needsLevel && (
        <Field label="Level" required error={errors.level}>
          <PickOne<string> label="Level" value={level} error={errors.level} many={24} placeholder="Pick the level" options={loc.levels.map((l) => ({ value: l, label: l }))}
            onChange={(v) => { setLevel(v); setZone(null); clear('level', 'zone', 'location_id'); }} />
        </Field>
      )}
      {!presetBlocked && zones.length > 0 && (
        <Field label="Pour" required error={errors.zone}>
          <PickOne<string> label="Pour" value={zone} error={errors.zone} options={zones.map((z) => ({ value: z, label: z }))} onChange={(v) => { setZone(v); clear('zone', 'location_id'); }} />
        </Field>
      )}
      {siteId && readyData && !nothing && !presetBlocked && (
        <>
          <Field label="Grade" required error={errors.grade}>
            {meta.loading && !meta.data ? skeleton
              : grades.length ? <PickOne<string> label="Grade" value={grade} error={errors.grade} options={grades.map((g) => ({ value: g.name, label: g.name }))} onChange={(v) => { setGrade(v); clear('grade'); }} />
                : <p className="text-xs text-fg-muted">No grades yet. Add them in BMS settings › Concrete.</p>}
          </Field>
          <Field label="Planned m³" error={errors.planned_m3}>
            <input type="number" inputMode="decimal" min={0} step="any" value={planned} onChange={(e) => { setPlanned(e.target.value); clear('planned_m3'); }} aria-label="Planned m³" placeholder="45" className={`${inputCls(errors.planned_m3)} h-12 text-lg font-semibold sm:max-w-[10rem]`} />
          </Field>
          <Field label="Supplier (RMC)" required={!siteMix} error={errors.supplier_party_id} hint={suppliers.length ? (siteMix ? 'Leave empty for site-mixed concrete.' : undefined) : 'No suppliers at this site yet (BMS settings › Parties).'}>
            {suppliers.length > 0 && <PickOne<number> label="Supplier" value={supplierId} error={errors.supplier_party_id} many={10} placeholder={siteMix ? 'Site mix (no supplier)' : 'Pick the supplier'} options={suppliers.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setSupplierId(toggle(supplierId, v)); clear('supplier_party_id'); }} />}
          </Field>
          <Field label="Contractor" error={errors.party_id} hint={contractors.length ? undefined : 'No contractors at this site yet (BMS settings › Parties).'}>
            {contractors.length > 0 && <PickOne<number> label="Contractor" value={partyId} error={errors.party_id} many={10} placeholder="No contractor" options={contractors.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setPartyId(toggle(partyId, v)); clear('party_id'); }} />}
          </Field>
          <Field label="Started at" error={errors.started_at}>
            <input type="datetime-local" value={startedAt} max={toLocalInput(new Date())} onChange={(e) => { setStartedAt(e.target.value); clear('started_at'); }} aria-label="Started at" className={`${inputCls(errors.started_at)} sm:max-w-xs`} />
          </Field>
          <More open={Boolean(errors.pump || errors.note)}>
            <Field label="Pump" error={errors.pump}>
              <input value={pump} maxLength={120} onChange={(e) => setPump(e.target.value)} aria-label="Pump" placeholder="Boom pump 36 m" className={inputCls(errors.pump)} />
            </Field>
            <Field label="Note" error={errors.note}>
              <textarea rows={2} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" className={areaCls(errors.note)} />
            </Field>
          </More>
        </>
      )}
    </StepDrawer>
  );
}
