'use client';

import React from 'react';
import { orgToday } from '@/lib/datetime';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import * as api from '../../api/safety.api';
import type { DocResult, RegisterDocumentDetail } from '../../api/safety.api';
import { DOC_FILES, DOC_GROUP_LABEL } from '../../constants/safety.constants';
import { useStep } from '../billing/parts';
import { StepDrawer } from '../pours/parts';
import { dropErrors, More, otherErrors, PickOne } from '../ui';
import { uploadFile } from '../safety/parts';

const COMPANY = 0;
const SHOWN = ['site_id', 'type_code', 'title', 'number', 'revision', 'result', 'issued_on', 'valid_to', 'location_id', 'level', 'party_id', 'material_id', 'equipment', 'note', 'files', 'replaces_id'];

/**
 * Add a document to the register: where it belongs (a site, or the whole company), its type (from the settings), what it
 * is, pass or fail for tests, the end date when the type ends, and the PDF or photos. With `replaces` it is the new
 * revision of that document: same type and site, and the old one becomes an old revision.
 */
export function AddDocumentDrawer({ open, defaultSiteId, replaces, company: companyHint, onClose, onDone }: {
  open: boolean; defaultSiteId?: number | null; replaces?: RegisterDocumentDetail | null;
  /** From the list's `can.company` while the form loads; the form's `can.company` decides. */
  company?: boolean; onClose: () => void; onDone: (d: RegisterDocumentDetail) => void;
}) {
  const today = orgToday();
  const [siteId, setSiteId] = React.useState<number | null>(null);
  const [typeCode, setTypeCode] = React.useState<string | null>(null);
  const [title, setTitle] = React.useState('');
  const [number, setNumber] = React.useState('');
  const [revision, setRevision] = React.useState('');
  const [result, setResult] = React.useState<DocResult | null>(null);
  const [issued, setIssued] = React.useState('');
  const [validTo, setValidTo] = React.useState('');
  const [locationId, setLocationId] = React.useState<string>('');
  const [level, setLevel] = React.useState('');
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [materialId, setMaterialId] = React.useState<number | null>(null);
  const [equipment, setEquipment] = React.useState('');
  const [note, setNote] = React.useState('');
  const [files, setFiles] = React.useState<QsPhoto[]>([]);
  const s = useStep<RegisterDocumentDetail>(onDone, '');
  const { reset, setErrors } = s;

  React.useEffect(() => {
    if (!open) return;
    const r = replaces || null;
    setSiteId(r ? r.site_id : defaultSiteId ?? null); setTypeCode(r ? r.type_code : null); setTitle(r ? r.title : ''); setNumber(r?.number || ''); setRevision('');
    setResult(null); setIssued(''); setValidTo(''); setLocationId(r?.location_id || ''); setLevel(r?.level || ''); setPartyId(r?.party?.id ?? null);
    setMaterialId(r?.material?.id ?? null); setEquipment(r?.equipment || ''); setNote(''); setFiles([]); reset();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const form = useAsync(() => api.documentForm(siteId || null), [siteId], open && siteId !== null);
  const base = useAsync(() => api.documentForm(null), [], open);
  const f = form.data;
  const sites = base.data?.sites || [];
  const types = f?.types || base.data?.types || [];
  const type = types.find((t) => t.code === typeCode) || null;
  const places = siteId ? f?.places || [] : [];
  const loc = places.find((p) => p.id === locationId) || null;
  // Company-wide documents: only for those the server allows (can.company).
  const company = base.data ? Boolean(base.data.can?.company) : Boolean(companyHint);
  React.useEffect(() => { if (open && siteId === null && !replaces && sites.length === 1 && !company) setSiteId(sites[0].id); }, [open, siteId, replaces, sites, company]);

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const fixed = Boolean(replaces);

  const submit = () => {
    const e: Record<string, string> = {};
    if (siteId === null) e.site_id = 'Pick the site';
    if (!type) e.type_code = 'Pick the document type';
    if (!title.trim()) e.title = 'Write what it is';
    if (issued && issued > today) e.issued_on = 'Pick the date (not ahead)';
    if (type?.group === 'test' && !result) e.result = 'Pass or fail';
    if (type?.expiry && !validTo) e.valid_to = 'Valid until when';
    else if (validTo && issued && validTo < issued) e.valid_to = 'Must be after the issue date';
    if (!files.length) e.files = 'Add the document (PDF or photo)';
    void s.run(e, () => api.addDocument({
      site_id: siteId || COMPANY, type_code: type!.code, title: title.trim(), number: number.trim() || null, revision: revision.trim() || null,
      result: type?.group === 'test' ? result : null, issued_on: issued || null, valid_to: type?.expiry ? validTo || null : null,
      location_id: siteId && locationId ? locationId : null, level: siteId && locationId && level ? level : null,
      party_id: partyId, material_id: materialId, equipment: equipment.trim() || null, note: note.trim() || null, files: toPhotos(files),
      replaces_id: replaces?.id ?? null,
    }));
  };

  const e = s.errors;
  const siteOptions = [...(company ? [{ value: COMPANY, label: 'Whole company' }] : []), ...sites.map((x) => ({ value: x.id, label: x.code ? `${x.name} (${x.code})` : x.name }))];
  const siteName = siteId === COMPANY ? 'Whole company' : sites.find((x) => x.id === siteId)?.name || replaces?.site?.name || '';
  return (
    <StepDrawer open={open} title={replaces ? `New revision of ${replaces.title}` : 'Add document'} onClose={onClose} busy={s.busy} cta={replaces ? 'Add revision' : 'Add document'}
      onSubmit={submit} general={s.general || base.error || otherErrors(e, (k) => SHOWN.includes(k))}>
      {fixed ? (
        <p className="text-xs text-fg-muted">{replaces!.type_name} · {siteName}{replaces!.revision ? ` · now ${replaces!.revision}` : ''}. The old one is kept as an old revision.</p>
      ) : (
        <>
          <Field label="Where it belongs" required error={e.site_id} hint={siteId === COMPANY ? 'Shows at every site.' : undefined}>
            {base.loading && !base.data ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" /> : (
              <PickOne<number> label="Where it belongs" value={siteId} many={8} placeholder="Pick the site" error={e.site_id} options={siteOptions}
                onChange={(v) => { setSiteId(v); setLocationId(''); setLevel(''); setPartyId(null); clear('site_id', 'location_id', 'level', 'party_id'); }} />
            )}
          </Field>
          <Field label="Document type" required error={e.type_code} hint={type ? `${DOC_GROUP_LABEL[type.group]}${type.expiry ? ' · has an end date' : ''}` : undefined}>
            {types.length ? (
              <PickOne<string> label="Document type" value={typeCode} error={e.type_code} options={types.map((t) => ({ value: t.code, label: t.name }))}
                onChange={(v) => { setTypeCode(v); setResult(null); clear('type_code', 'result', 'valid_to'); }} />
            ) : <p className="text-xs text-fg-muted">No document types are set up. Add them in BMS settings › Registers.</p>}
          </Field>
        </>
      )}

      <Field label="What it is" required error={e.title}>
        <input value={title} maxLength={200} onChange={(x) => { setTitle(x.target.value); clear('title'); }} aria-label="What it is" placeholder="TMT 12 mm batch 44" className={inputCls(e.title)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Number" error={e.number}>
          <input value={number} maxLength={80} onChange={(x) => setNumber(x.target.value)} aria-label="Number" placeholder="TC-44" className={inputCls(e.number)} />
        </Field>
        <Field label="Revision" error={e.revision}>
          <input value={revision} maxLength={20} onChange={(x) => setRevision(x.target.value)} aria-label="Revision" placeholder="R1" className={inputCls(e.revision)} />
        </Field>
      </div>

      {type?.group === 'test' && (
        <Field label="Result" required error={e.result}>
          <PickOne<DocResult> label="Result" value={result} error={e.result} options={[{ value: 'pass', label: 'Pass' }, { value: 'fail', label: 'Fail' }]} onChange={(v) => { setResult(v); clear('result'); }} />
        </Field>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Issued on" error={e.issued_on}>
          <input type="date" value={issued} max={today} onChange={(x) => { setIssued(x.target.value); clear('issued_on', 'valid_to'); }} aria-label="Issued on" className={inputCls(e.issued_on)} />
        </Field>
        {type?.expiry && (
          <Field label="Valid until" required error={e.valid_to} hint={type.remind_days ? `A reminder goes ${type.remind_days} days before.` : undefined}>
            <input type="date" value={validTo} min={issued || undefined} onChange={(x) => { setValidTo(x.target.value); clear('valid_to'); }} aria-label="Valid until" className={inputCls(e.valid_to)} />
          </Field>
        )}
      </div>

      <Field label="Files" required error={e.files} hint="1 to 5 files: a PDF or photos.">
        <PhotoPicker value={files} max={5} upload={uploadFile} accept={DOC_FILES} label="Add file" error={e.files} ariaLabel="Add document file" onChange={(v) => { setFiles(v); clear('files'); }} />
      </Field>

      <More open={Boolean(e.location_id || e.level || e.party_id || e.material_id || e.equipment || e.note)}>
        {!fixed && siteId !== null && siteId !== COMPANY && places.length > 0 && (
          <>
            <Field label="Tower or area" error={e.location_id}>
              <PickOne<string> label="Tower or area" value={locationId} error={e.location_id}
                options={[{ value: '', label: 'Whole site' }, ...places.map((p) => ({ value: p.id, label: p.name }))]} onChange={(v) => { setLocationId(v); setLevel(''); clear('location_id', 'level'); }} />
            </Field>
            {loc && loc.levels.length > 0 && (
              <Field label="Level" error={e.level}>
                <PickOne<string> label="Level" value={level} many={20} placeholder="Whole tower" error={e.level}
                  options={[{ value: '', label: 'Whole tower' }, ...loc.levels.map((l) => ({ value: l, label: l }))]} onChange={(v) => { setLevel(v); clear('level'); }} />
              </Field>
            )}
          </>
        )}
        {(f?.parties?.length || 0) > 0 && (
          <Field label="Company (lab, supplier, insurer)" error={e.party_id}>
            <select value={partyId ?? ''} onChange={(x) => { setPartyId(Number(x.target.value) || null); clear('party_id'); }} aria-label="Company" className={inputCls(e.party_id)}>
              <option value="">None</option>
              {f!.parties!.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
        )}
        {(f?.materials.length || 0) > 0 && (
          <Field label="Material" error={e.material_id}>
            <select value={materialId ?? ''} onChange={(x) => { setMaterialId(Number(x.target.value) || null); clear('material_id'); }} aria-label="Material" className={inputCls(e.material_id)}>
              <option value="">None</option>
              {f!.materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Equipment" error={e.equipment} hint={type?.group === 'calibration' ? 'The instrument calibrated, like Cube testing machine.' : undefined}>
          <input value={equipment} maxLength={160} onChange={(x) => setEquipment(x.target.value)} aria-label="Equipment" className={inputCls(e.equipment)} />
        </Field>
        <Field label="Note" error={e.note}>
          <textarea rows={2} maxLength={1000} value={note} onChange={(x) => setNote(x.target.value)} aria-label="Note" className={areaCls(e.note)} />
        </Field>
      </More>
      {e.replaces_id && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{e.replaces_id}</p>}
    </StepDrawer>
  );
}
