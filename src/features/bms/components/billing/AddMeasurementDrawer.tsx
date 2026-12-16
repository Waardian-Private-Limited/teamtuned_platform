'use client';

import React from 'react';
import { Check } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { orgToday } from '@/lib/datetime';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { shortDate, toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/billing.api';
import type { FormContract, MeasurementDetail, Proposal } from '../../api/billing.api';
import { upload } from '../../api/inspections.api';
import { qtyText } from '../../constants/commercial.constants';
import { NumInput } from '../commercial/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';
import { red, sitesInReach, useStep, workOf } from './parts';

const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);
const uploadFile = (f: File) => upload(f);
const skeleton = <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />;
const contractLabel = (c: FormContract) => `${c.number} · ${c.party.name}`;

/** Site, then one of its active contracts (from the measurement form). Picks the only one by itself. */
function useSiteContract(open: boolean, defaults: { siteId?: number | null; contractId?: number | null }) {
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [contractId, setContractId] = React.useState<number | null>(null);
  React.useEffect(() => { if (open) { setSiteId(defaults.siteId ?? null); setContractId(defaults.contractId ?? null); } }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const sites = useAsync(sitesInReach, [], open);
  const list = sites.data || [];
  React.useEffect(() => { if (open && !siteId && list.length === 1) setSiteId(list[0].id); }, [open, siteId, list]);
  const form = useAsync(() => api.measurementForm(siteId!), [siteId], open && Boolean(siteId));
  const ready = Boolean(siteId && form.data);
  const contracts = ready ? form.data!.contracts : [];
  React.useEffect(() => {
    if (!open || !ready) return;
    if (contractId && !contracts.some((c) => c.id === contractId)) setContractId(null);
    else if (!contractId && contracts.length === 1) setContractId(contracts[0].id);
  }, [open, ready, contracts, contractId]);
  const contract = contracts.find((c) => c.id === contractId) || null;
  return { siteId, setSiteId, contractId, setContractId, sites, list, form, contracts, contract, places: ready ? form.data!.places : [] };
}

type SC = ReturnType<typeof useSiteContract>;

function SiteContractFields({ sc, errors, onPick }: { sc: SC; errors: Record<string, string>; onPick: () => void }) {
  return (
    <>
      {sc.sites.error && <p className={cx('text-sm', red)}>{sc.sites.error}</p>}
      {sc.list.length !== 1 && (
        <Field label="Site" required error={errors.site_id}>
          {sc.sites.loading && !sc.sites.data ? skeleton
            : sc.list.length ? <PickOne<number> label="Site" value={sc.siteId} error={errors.site_id} many={8} placeholder="Pick the site" options={sc.list.map((s) => ({ value: s.id, label: s.name }))}
              onChange={(v) => { sc.setSiteId(v); sc.setContractId(null); onPick(); }} />
              : <p className="text-xs text-fg-muted">No sites assigned to you.</p>}
        </Field>
      )}
      {sc.siteId && (
        <Field label="Contract" required error={errors.contract_id}>
          {sc.form.loading && !sc.form.data ? skeleton
            : sc.form.error ? <p className={cx('text-xs', red)}>{sc.form.error}</p>
              : sc.contracts.length ? <PickOne<number> label="Contract" value={sc.contractId} error={errors.contract_id} many={8} placeholder="Pick the contract"
                options={sc.contracts.map((c) => ({ value: c.id, label: contractLabel(c), hint: c.title }))} onChange={(v) => { sc.setContractId(v); onPick(); }} />
                : <p className="text-xs text-fg-muted">No active contract at this site.</p>}
        </Field>
      )}
    </>
  );
}

const STAGE_SHARES = [{ value: '1', label: 'Whole level' }, { value: '0.5', label: 'Half' }, { value: '0.25', label: 'Quarter' }];
const FIELDS = ['site_id', 'contract_id', 'contract_item_id', 'stage_id', 'location_id', 'level', 'zone', 'quantity', 'work_date', 'details', 'photos', 'note'];

/**
 * Enter a measurement: site, contract, the work item or the stage, tower, level and pour, quantity, how it was measured,
 * the work date and photos. It goes straight to certification.
 */
export function AddMeasurementDrawer({ open, defaultSiteId, defaultContractId, onClose, onDone }: {
  open: boolean; defaultSiteId?: number | null; defaultContractId?: number | null; onClose: () => void; onDone: (m: MeasurementDetail) => void;
}) {
  const sc = useSiteContract(open, { siteId: defaultSiteId, contractId: defaultContractId });
  const s = useStep<MeasurementDetail>(onDone, '');
  const [kind, setKind] = React.useState<'item' | 'stage' | null>(null);
  const [itemId, setItemId] = React.useState<number | null>(null);
  const [stageId, setStageId] = React.useState<number | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [zone, setZone] = React.useState<string | null>(null);
  const [quantity, setQuantity] = React.useState('');
  const [details, setDetails] = React.useState('');
  const [workDate, setWorkDate] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const [clientUuid, setClientUuid] = React.useState<string | undefined>();
  const { reset, setErrors } = s;

  const clearWork = () => { setKind(null); setItemId(null); setStageId(null); setLocationId(null); setLevel(null); setZone(null); setQuantity(''); };
  React.useEffect(() => {
    if (!open) return;
    clearWork(); setDetails(''); setWorkDate(orgToday()); setPhotos([]); setNote(''); setClientUuid(uuid()); reset();
  }, [open, reset]);

  const c = sc.contract;
  const hasItems = Boolean(c && c.billing_mode !== 'stage' && c.items.length);
  const hasStages = Boolean(c && c.billing_mode !== 'item' && c.stages.length);
  const both = hasItems && hasStages;
  const k = both ? kind : hasItems ? 'item' : hasStages ? 'stage' : null;
  const item = k === 'item' ? c?.items.find((i) => i.id === itemId) || null : null;
  const places = c ? sc.places.filter((p) => !c.location_ids || c.location_ids.includes(p.id)) : [];
  React.useEffect(() => { if (open && c && !locationId && places.length === 1) setLocationId(places[0].id); }, [open, c, locationId, places]);
  const place = places.find((p) => p.id === locationId) || null;
  const lv = place?.levels.find((l) => l.name === level) || null;
  const zones = lv?.zones || [];
  const clear = (...keys: string[]) => setErrors((e) => dropErrors(e, ...keys));

  const save = () => {
    const e: Record<string, string> = {};
    const q = Number(quantity);
    if (!sc.siteId) e.site_id = 'Pick the site';
    else if (!c) e.contract_id = 'Pick the contract';
    else {
      if (!k) e.contract_item_id = 'Pick what was done';
      else if (k === 'item' && !itemId) e.contract_item_id = 'Pick the work item';
      else if (k === 'stage' && !stageId) e.stage_id = 'Pick the stage';
      if (!place) e.location_id = 'Pick the tower or area';
      else if (k === 'stage' && place.levels.length && !level) e.level = 'Pick the level';
      if (quantity.trim() === '' || !(q > 0)) e.quantity = k === 'stage' ? 'Share of the level done: 1 = whole level' : 'Quantity done, like 12.5';
      else if (k === 'stage' && q > 1) e.quantity = 'Share of the level done: 1 = whole level, 0.5 = half';
    }
    void s.run(e, async () => {
      const out = await api.createMeasurement({
        contract_id: c!.id, ...(k === 'item' ? { contract_item_id: itemId } : { stage_id: stageId }), location_id: place!.id,
        level: level || null, zone: zone || null, quantity: q, work_date: workDate || null, details: details.trim() || null,
        photos: toPhotos(photos), note: note.trim() || null, client_uuid: clientUuid,
      });
      return out;
    });
  };

  const shown = (key: string) => FIELDS.includes(key) && !(key === 'site_id' && sc.list.length === 1);
  const rest = s.general || otherErrors(s.errors, shown);
  const e = s.errors;
  const unit = k === 'stage' ? 'level' : item?.unit || '';

  return (
    <StepDrawer open={open} title="Add measurement" onClose={onClose} busy={s.busy} cta="Send to certify" onSubmit={save} general={rest}>
      <SiteContractFields sc={sc} errors={e} onPick={() => { clearWork(); clear('site_id', 'contract_id', 'contract_item_id', 'stage_id', 'location_id', 'level', 'zone', 'quantity'); }} />
      {c && (
        <>
          {both && (
            <Field label="What was done" required error={!k ? e.contract_item_id : undefined}>
              <PickOne<'item' | 'stage'> label="What was done" value={kind} error={!k ? e.contract_item_id : undefined}
                options={[{ value: 'item', label: 'A work item' }, { value: 'stage', label: 'A stage' }]}
                onChange={(v) => { setKind(v); setItemId(null); setStageId(null); setQuantity(''); clear('contract_item_id', 'stage_id', 'quantity'); }} />
            </Field>
          )}
          {!hasItems && !hasStages && <p className="text-xs text-fg-muted">This contract has no items or stages yet.</p>}
          {k === 'item' && (
            <Field label="Work item" required error={e.contract_item_id}>
              <PickOne<number> label="Work item" value={itemId} error={e.contract_item_id} many={8} placeholder="Pick the work item"
                options={c.items.map((i) => ({ value: i.id, label: `${i.code} · ${i.description}`, hint: i.unit }))} onChange={(v) => { setItemId(v); clear('contract_item_id'); }} />
            </Field>
          )}
          {k === 'stage' && (
            <Field label="Stage" required error={e.stage_id}>
              <PickOne<number> label="Stage" value={stageId} error={e.stage_id} many={8} placeholder="Pick the stage"
                options={c.stages.map((x) => ({ value: x.stage_id, label: x.name }))} onChange={(v) => { setStageId(v); clear('stage_id'); }} />
            </Field>
          )}
          <Field label="Tower or area" required error={e.location_id}>
            {places.length ? <PickOne<string> label="Tower or area" value={locationId} error={e.location_id} placeholder="Pick the tower or area"
              options={places.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setLocationId(v); setLevel(null); setZone(null); clear('location_id', 'level', 'zone'); }} />
              : <p className="text-xs text-fg-muted">No tower or area this contract covers.</p>}
          </Field>
          {place && place.levels.length > 0 && (
            <Field label="Level" required={k === 'stage'} error={e.level}>
              <PickOne<string> label="Level" value={level} error={e.level} many={24} placeholder="Pick the level" options={place.levels.map((l) => ({ value: l.name, label: l.name }))}
                onChange={(v) => { setLevel(v === level && k !== 'stage' ? null : v); setZone(null); clear('level', 'zone'); }} />
            </Field>
          )}
          {zones.length > 0 && (
            <Field label="Pour" error={e.zone} hint="Leave empty for the whole level.">
              <PickOne<string> label="Pour" value={zone} error={e.zone} options={zones.map((z) => ({ value: z, label: z }))} onChange={(v) => { setZone(v === zone ? null : v); clear('zone'); }} />
            </Field>
          )}
          <Field label={k === 'stage' ? 'Share of the level done' : 'Quantity done'} required error={e.quantity}>
            <div className="space-y-2">
              {k === 'stage' && <PickOne<string> label="Share of the level" value={STAGE_SHARES.some((x) => Number(x.value) === Number(quantity)) ? String(Number(quantity)) : null} options={STAGE_SHARES} onChange={(v) => { setQuantity(v); clear('quantity'); }} />}
              <NumInput label="Quantity" value={quantity} error={e.quantity} suffix={unit} placeholder={k === 'stage' ? '1' : '12.5'} className="sm:max-w-[14rem]" onChange={(v) => { setQuantity(v); clear('quantity'); }} />
            </div>
          </Field>
          <Field label="How it was measured" error={e.details}>
            <input value={details} maxLength={500} onChange={(x) => setDetails(x.target.value)} aria-label="How it was measured" placeholder="12 m × 3 m × 0.23 m, 4 walls" className={inputCls(e.details)} />
          </Field>
          <Field label="Work date" error={e.work_date}>
            <input type="date" value={workDate} max={orgToday()} onChange={(x) => { setWorkDate(x.target.value); clear('work_date'); }} aria-label="Work date" className={`${inputCls(e.work_date)} sm:max-w-xs`} />
          </Field>
          <Field label="Photos" error={e.photos}>
            <PhotoPicker value={photos} max={6} upload={uploadFile} error={e.photos} ariaLabel="Add measurement photo" onChange={setPhotos} />
          </Field>
          <More open={Boolean(e.note)}>
            <Field label="Note" error={e.note}>
              <textarea rows={2} maxLength={1000} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
            </Field>
          </More>
        </>
      )}
    </StepDrawer>
  );
}

/**
 * Measurements from finished pours and approved stages that are not measured yet: tick the ones to send for
 * certification. Quantity and place come from the pour or the inspection.
 */
export function ProposalsDrawer({ open, defaultSiteId, defaultContractId, onClose, onDone }: {
  open: boolean; defaultSiteId?: number | null; defaultContractId?: number | null; onClose: () => void; onDone: (created: number) => void;
}) {
  const sc = useSiteContract(open, { siteId: defaultSiteId, contractId: defaultContractId });
  const s = useStep<{ created: number; ids: number[] }>((r) => onDone(r.created), '');
  const [picked, setPicked] = React.useState<Set<string>>(new Set());
  const { reset } = s;
  React.useEffect(() => { if (open) { setPicked(new Set()); reset(); } }, [open, reset]);
  const list = useAsync(() => api.proposals(sc.contractId!), [sc.contractId], open && Boolean(sc.contractId));
  const items = (sc.contractId && list.data ? list.data.items : []) || [];
  const keyOf = (p: Proposal) => `${p.source}:${p.source_id}`;
  const toggle = (p: Proposal) => setPicked((cur) => { const n = new Set(cur); if (n.has(keyOf(p))) n.delete(keyOf(p)); else n.add(keyOf(p)); return n; });

  const save = () => void s.run(
    !sc.contractId ? { contract_id: 'Pick the contract' } : !picked.size ? { items: 'Tick what to measure' } : {},
    () => api.acceptProposals(sc.contractId!, items.filter((p) => picked.has(keyOf(p))).map((p) => ({ source: p.source, source_id: p.source_id }))),
  );
  const rest = s.general || otherErrors(s.errors, (k) => ['site_id', 'contract_id', 'items'].includes(k));

  return (
    <StepDrawer open={open} title="From pours and stages" onClose={onClose} busy={s.busy} cta={picked.size ? `Send ${picked.size} to certify` : 'Send to certify'} onSubmit={save} general={rest}>
      <SiteContractFields sc={sc} errors={s.errors} onPick={() => { setPicked(new Set()); s.setErrors({}); }} />
      {sc.contractId && (
        <Field label="Ready to measure" error={s.errors.items} hint="Finished pours and approved stages of this contract, not measured yet.">
          {list.loading && !list.data ? <div className="h-24 animate-pulse rounded-lg bg-bg-subtle" />
            : list.error ? <p className={cx('text-xs', red)}>{list.error}</p>
              : !items.length ? <p className="text-xs text-fg-muted">Nothing new to measure.</p>
                : (
                  <ul className={cx('divide-y divide-line/60 rounded-lg border', s.errors.items ? 'border-[var(--tt-danger)]' : 'border-line')}>
                    {items.map((p) => {
                      const on = picked.has(keyOf(p));
                      return (
                        <li key={keyOf(p)}>
                          <button type="button" role="checkbox" aria-checked={on} onClick={() => { toggle(p); s.setErrors({}); }}
                            className="flex w-full items-start gap-3 px-3 py-2.5 text-left hover:bg-bg-subtle">
                            <span className={cx('mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border', on ? 'border-fg bg-fg text-[var(--tt-on-primary)]' : 'border-line')}>
                              {on && <Check className="h-3.5 w-3.5" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold text-fg">{workOf({ kind: p.kind, item: p.item, stage: p.stage })}</span>
                              <span className="block text-[11px] text-fg-muted">{p.place} · {p.source === 'pour' ? 'Pour' : 'Inspection'} {p.label}{p.work_date ? ` · ${shortDate(p.work_date)}` : ''}</span>
                            </span>
                            <span className="whitespace-nowrap text-sm font-semibold tabular-nums text-fg">{qtyText(p.quantity)} <span className="text-[11px] font-normal text-fg-muted">{p.kind === 'stage' ? 'level' : p.item?.unit}</span></span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
        </Field>
      )}
    </StepDrawer>
  );
}

/** Saved photos (edit keeps them) plus new ones. */
export function PhotosField({ value, onChange, error }: { value: QsPhoto[]; onChange: (v: QsPhoto[]) => void; error?: string }) {
  return (
    <Field label="Photos" error={error}>
      <PhotoPicker value={value} max={6} upload={uploadFile} error={error} ariaLabel="Add measurement photo" onChange={onChange} />
    </Field>
  );
}
