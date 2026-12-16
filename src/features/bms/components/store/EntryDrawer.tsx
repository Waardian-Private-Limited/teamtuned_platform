'use client';

import React from 'react';
import { cx } from '@/theme/tokens';
import { addDays, orgToday } from '@/lib/datetime';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import { upload } from '../../api/inspections.api';
import * as api from '../../api/materials.api';
import type { EntryDetail, EntryKind, StoreMeta } from '../../api/materials.api';
import { numOrNull, qtyText } from '../../constants/commercial.constants';
import { ENTRY_LABEL, OUTGOING, STORE_FILES } from '../../constants/materials.constants';
import { NumInput, RupeeInput } from '../commercial/parts';
import { useStep, red } from '../billing/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';

const uploadFile = (f: File) => upload(f);
const uuid = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : undefined);
const FIELDS = ['material_id', 'quantity', 'txn_date', 'party_id', 'location_id', 'level', 'zone', 'to_site_id', 'challan_no', 'vehicle_no', 'rate', 'photos', 'certificates', 'note'];

/** What the drawer asks, per kind: a title line and the words of the company pick. */
const HINT: Record<EntryKind, string> = {
  inward: 'Material that came to this site.',
  issue: 'Material given out for work. No contractor = own team.',
  return: 'Material given back to the store. No contractor = own team.',
  transfer: 'Material sent from this site to another site.',
  wastage: 'Material lost, broken or spoiled at this site.',
  adjust: 'Stock count does not match the register.',
};

/**
 * One store entry at a site: only the fields of that kind. Material, quantity (with the unit, and what is in stock for
 * outgoing kinds), the company (supplier or client, contractor), the place, the other site, challan, photos and
 * certificates as the store rules ask, the date (today, or a few days back).
 */
export function EntryDrawer({ open, kind, siteId, meta, onClose, onDone }: {
  open: boolean; kind: EntryKind; siteId: number; meta: StoreMeta; onClose: () => void; onDone: (d: EntryDetail) => void;
}) {
  const s = useStep<EntryDetail>(onDone, '');
  const [materialId, setMaterialId] = React.useState<number | null>(null);
  const [qty, setQty] = React.useState('');
  const [more, setMore] = React.useState<'plus' | 'minus'>('minus');
  const [date, setDate] = React.useState('');
  const [freeIssue, setFreeIssue] = React.useState(false);
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [locationId, setLocationId] = React.useState<string | null>(null);
  const [level, setLevel] = React.useState<string | null>(null);
  const [zone, setZone] = React.useState<string | null>(null);
  const [toSiteId, setToSiteId] = React.useState<number | null>(null);
  const [challan, setChallan] = React.useState('');
  const [vehicle, setVehicle] = React.useState('');
  const [rate, setRate] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const [certs, setCerts] = React.useState<QsPhoto[]>([]);
  const [note, setNote] = React.useState('');
  const [clientUuid, setClientUuid] = React.useState<string | undefined>();
  const { reset, setErrors } = s;

  React.useEffect(() => {
    if (!open) return;
    reset();
    setMaterialId(null); setQty(''); setMore('minus'); setDate(orgToday()); setFreeIssue(false); setPartyId(null);
    setLocationId(null); setLevel(null); setZone(null); setToSiteId(null); setChallan(''); setVehicle(''); setRate('');
    setPhotos([]); setCerts([]); setNote(''); setClientUuid(uuid());
  }, [open, kind, reset]);

  const settings = meta.settings;
  const material = meta.materials.find((m) => m.id === materialId) || null;
  const unit = material?.unit || '';
  const inStock = material ? meta.stock?.find((x) => x.material_id === material.id)?.balance ?? 0 : null;
  const outgoing = OUTGOING.includes(kind) || (kind === 'adjust' && more === 'minus');
  const places = meta.places || [];
  const loc = places.find((p) => p.id === locationId) || null;
  const lv = loc?.levels.find((l) => l.name === level) || null;
  const zones = lv?.zones || [];
  const today = orgToday();
  const earliest = addDays(today, -settings.backdate_days);
  const needPhoto = kind === 'inward' && settings.challan_photo === 'required';
  const needCert = kind === 'inward' && settings.certificate === 'required' && Boolean(material) && settings.certificate_kinds.includes(material!.kind);
  const parties = kind === 'inward' ? (freeIssue ? meta.customers : meta.suppliers) || [] : meta.contractors || [];
  const partyWord = kind === 'inward' ? (freeIssue ? 'Client' : 'Supplier') : 'Contractor';

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const toggle = (cur: number | null, v: number) => (cur === v ? null : v);
  const e = s.errors;

  const save = () => {
    const local: Record<string, string> = {};
    if (!material) local.material_id = 'Pick the material';
    const q = numOrNull(qty);
    if (q === null || !(q > 0)) local.quantity = 'How much';
    else if (!settings.allow_negative_stock && outgoing && inStock !== null && q > inStock + 0.0005) local.quantity = `Only ${qtyText(Math.max(0, inStock))} ${unit} in stock`;
    if (!date) local.txn_date = 'Pick the date';
    if (kind === 'inward' && !partyId) local.party_id = freeIssue ? 'Pick the client' : 'Pick the supplier';
    if (kind === 'transfer' && !toSiteId) local.to_site_id = 'Pick the site it goes to';
    if ((kind === 'wastage' || kind === 'adjust') && !note.trim()) local.note = 'Say what happened';
    if (needPhoto && !photos.length) local.photos = 'Add a photo of the challan';
    if (needCert && !certs.length) local.certificates = 'Add the test certificate';
    const r = numOrNull(rate);
    if (r !== null && !(r >= 0)) local.rate = 'Rate per unit, 0 or more';
    void s.run(local, () => api.createTxn({
      site_id: siteId, kind, material_id: material!.id, quantity: kind === 'adjust' && more === 'minus' ? -q! : q!, txn_date: date || null,
      party_id: ['inward', 'issue', 'return'].includes(kind) ? partyId : null, free_issue: kind === 'inward' ? freeIssue : undefined,
      location_id: kind === 'issue' ? locationId : null, level: kind === 'issue' ? level : null, zone: kind === 'issue' ? zone : null,
      to_site_id: kind === 'transfer' ? toSiteId : null,
      challan_no: kind === 'inward' || kind === 'transfer' ? challan.trim() || null : null,
      vehicle_no: kind === 'inward' || kind === 'transfer' ? vehicle.trim() || null : null,
      rate: kind === 'inward' ? r : null, photos: toPhotos(photos), certificates: kind === 'inward' ? toPhotos(certs) : [], note: note.trim() || null, client_uuid: clientUuid,
    }));
  };

  const rest = s.general || otherErrors(e, (k) => FIELDS.includes(k));
  const noteMust = kind === 'wastage' || kind === 'adjust';
  const noteField = (
    <Field label={noteMust ? 'What happened' : 'Note'} required={noteMust} error={e.note}>
      <textarea rows={2} maxLength={1000} value={note} onChange={(x) => { setNote(x.target.value); clear('note'); }} aria-label={noteMust ? 'What happened' : 'Note'}
        placeholder={kind === 'wastage' ? 'Cement bags got wet in rain' : kind === 'adjust' ? 'Counted 12 bags less on 10 Dec' : ''} className={areaCls(e.note)} />
    </Field>
  );
  const challanFields = (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Challan number" error={e.challan_no}>
        <input value={challan} maxLength={60} onChange={(x) => { setChallan(x.target.value); clear('challan_no'); }} aria-label="Challan number" className={inputCls(e.challan_no)} />
      </Field>
      <Field label="Vehicle number" error={e.vehicle_no}>
        <input value={vehicle} maxLength={30} onChange={(x) => { setVehicle(x.target.value.toUpperCase()); clear('vehicle_no'); }} aria-label="Vehicle number" placeholder="MH12AB1234" className={inputCls(e.vehicle_no)} />
      </Field>
    </div>
  );

  return (
    <StepDrawer open={open} title={ENTRY_LABEL[kind]} onClose={onClose} busy={s.busy} cta="Save" onSubmit={save} general={rest}>
      <p className="text-xs text-fg-muted">{HINT[kind]}</p>

      <Field label="Material" required error={e.material_id}>
        {meta.materials.length ? (
          <PickOne<number> label="Material" value={materialId} error={e.material_id} many={12} placeholder="Pick the material"
            options={meta.materials.map((m) => ({ value: m.id, label: `${m.name} (${m.unit})` }))}
            onChange={(v) => { setMaterialId(v); clear('material_id', 'quantity', 'certificates'); }} />
        ) : <p className="text-xs text-fg-muted">No materials yet. Add them in BMS settings › Materials.</p>}
      </Field>

      {kind === 'adjust' && (
        <Field label="The count found">
          <PickOne<'plus' | 'minus'> label="The count found" value={more} options={[{ value: 'minus', label: 'Less than the register' }, { value: 'plus', label: 'More than the register' }]}
            onChange={(v) => { setMore(v); clear('quantity'); }} />
        </Field>
      )}

      <Field label={kind === 'adjust' ? 'Difference' : 'Quantity'} required error={e.quantity}
        hint={material && (outgoing || kind === 'adjust') ? <>In stock: <span className={cx('font-semibold', (inStock ?? 0) <= 0 ? red : 'text-fg')}>{qtyText(inStock)} {unit}</span></> : undefined}>
        <NumInput label="Quantity" value={qty} error={e.quantity} suffix={unit || undefined} placeholder="0" className="h-12 sm:max-w-[14rem]" onChange={(v) => { setQty(v); clear('quantity'); }} />
      </Field>

      {kind === 'inward' && (
        <Field label="Who sent it">
          <PickOne<'supplier' | 'client'> label="Who sent it" value={freeIssue ? 'client' : 'supplier'}
            options={[{ value: 'supplier', label: 'Bought from supplier' }, { value: 'client', label: 'Free from client' }]}
            onChange={(v) => { setFreeIssue(v === 'client'); setPartyId(null); clear('party_id'); }} />
        </Field>
      )}

      {['inward', 'issue', 'return'].includes(kind) && (
        <Field label={partyWord} required={kind === 'inward'} error={e.party_id}
          hint={parties.length ? (kind === 'inward' ? undefined : 'Tap again to clear: own team.') : `No ${partyWord.toLowerCase()}s at this site yet (BMS settings › Parties).`}>
          {parties.length > 0 && (
            <PickOne<number> label={partyWord} value={partyId} error={e.party_id} many={10} placeholder={kind === 'inward' ? `Pick the ${partyWord.toLowerCase()}` : 'Own team'}
              options={parties.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setPartyId(kind === 'inward' ? v : toggle(partyId, v)); clear('party_id'); }} />
          )}
        </Field>
      )}

      {kind === 'issue' && places.length > 0 && (
        <>
          <Field label="Where it is used" error={e.location_id} hint="Optional. Tap again to clear.">
            <PickOne<string> label="Tower or area" value={locationId} error={e.location_id} placeholder="Pick the tower or area" options={places.map((p) => ({ value: p.id, label: p.name }))}
              onChange={(v) => { setLocationId(locationId === v ? null : v); setLevel(null); setZone(null); clear('location_id', 'level', 'zone'); }} />
          </Field>
          {loc && loc.levels.length > 0 && (
            <Field label="Level" error={e.level}>
              <PickOne<string> label="Level" value={level} error={e.level} many={24} placeholder="Pick the level" options={loc.levels.map((l) => ({ value: l.name, label: l.name }))}
                onChange={(v) => { setLevel(level === v ? null : v); setZone(null); clear('level', 'zone'); }} />
            </Field>
          )}
          {zones.length > 0 && (
            <Field label="Pour" error={e.zone}>
              <PickOne<string> label="Pour" value={zone} error={e.zone} options={zones.map((z) => ({ value: z, label: z }))} onChange={(v) => { setZone(zone === v ? null : v); clear('zone'); }} />
            </Field>
          )}
        </>
      )}

      {kind === 'transfer' && (
        <Field label="Goes to site" required error={e.to_site_id}>
          {(meta.transfer_sites || []).length ? (
            <PickOne<number> label="Goes to site" value={toSiteId} error={e.to_site_id} many={8} placeholder="Pick the site"
              options={(meta.transfer_sites || []).map((x) => ({ value: x.id, label: x.name }))} onChange={(v) => { setToSiteId(v); clear('to_site_id'); }} />
          ) : <p className="text-xs text-fg-muted">No other site.</p>}
        </Field>
      )}

      {(kind === 'inward' || kind === 'transfer') && challanFields}

      {kind === 'inward' && (
        <>
          <Field label="Challan photo" required={needPhoto} error={e.photos}>
            <PhotoPicker value={photos} max={5} upload={uploadFile} accept={STORE_FILES} label="Add photo" error={e.photos} ariaLabel="Add challan photo" onChange={(v) => { setPhotos(v); clear('photos'); }} />
          </Field>
          {(needCert || certs.length > 0 || (material && settings.certificate_kinds.includes(material.kind))) && (
            <Field label="Test certificate" required={needCert} error={e.certificates} hint="Photo or PDF.">
              <PhotoPicker value={certs} max={5} upload={uploadFile} accept={STORE_FILES} label="Add file" error={e.certificates} ariaLabel="Add test certificate" onChange={(v) => { setCerts(v); clear('certificates'); }} />
            </Field>
          )}
        </>
      )}

      {noteMust && noteField}
      {kind === 'wastage' && (
        <Field label="Photo" error={e.photos}>
          <PhotoPicker value={photos} max={5} upload={uploadFile} accept={STORE_FILES} label="Add photo" error={e.photos} ariaLabel="Add photo" onChange={(v) => { setPhotos(v); clear('photos'); }} />
        </Field>
      )}

      <Field label="Date" error={e.txn_date} hint={settings.backdate_days ? `Today, or up to ${settings.backdate_days} days back.` : 'Today only.'}>
        <input type="date" value={date} min={earliest} max={today} onChange={(x) => { setDate(x.target.value); clear('txn_date'); }} aria-label="Date" className={`${inputCls(e.txn_date)} sm:max-w-xs`} />
      </Field>

      {!noteMust && (
        <More open={Boolean(e.note || e.rate)}>
          {kind === 'inward' && (
            <Field label={`Rate per ${unit || 'unit'}`} error={e.rate}>
              <RupeeInput label="Rate" value={rate} error={e.rate} className="sm:max-w-[12rem]" onChange={(v) => { setRate(v); clear('rate'); }} />
            </Field>
          )}
          {noteField}
        </More>
      )}
    </StepDrawer>
  );
}
