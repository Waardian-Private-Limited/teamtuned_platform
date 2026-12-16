'use client';

import React from 'react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Drawer } from '@/components/ui/Drawer';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { areaCls, Field, inputCls, PhotoPicker } from '@/features/quality-safety/components/parts';
import type { StepPlace } from '@/features/quality-safety/hooks/useStepPlace';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as parties from '../../api/parties.api';
import type { PartyRow, PartyTag } from '../../api/parties.api';
import * as api from '../../api/inspections.api';
import type { InspectionDetail } from '../../api/inspections.api';
import { PROOF_ACCEPT, SIGNER_TAGS } from '../../constants/inspections.constants';
import { dropErrors, fromLocalInput, More, otherErrors, PickOne, toLocalInput } from '../ui';

const upload = (f: File) => api.upload(f);
const ALL_TAGS: PartyTag[] = ['customer', 'consultant', 'lab', 'contractor', 'supplier'];

/** Companies that may sign this stage at the site (linked to it, or to every site): one request per tag the stage names. */
async function signers(tags: PartyTag[], siteId: number): Promise<PartyRow[]> {
  const lists = await Promise.all((tags.length ? tags : ALL_TAGS).map((tag) => parties.list({ tag, status: 'active', page: 1, site_id: siteId })
    .then((r) => r.items)));
  const seen = new Map<number, PartyRow>();
  lists.flat().forEach((p) => seen.set(p.id, p));
  return [...seen.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/**
 * Record the client / PMC / consultant sign-off, on the party's behalf: which company, who signed (one of their people,
 * or a typed name), when, and the proof (a photo of the signed page or the signed PDF, as the stage asks).
 */
export function SignoffDrawer({ open, ins, place, onClose, onDone }: { open: boolean; ins: InspectionDetail; place: StepPlace; onClose: () => void; onDone: (d: InspectionDetail) => void }) {
  const list = useAsync(() => signers(ins.stage.signoff_tags, ins.site.id), [ins.stage.signoff_tags.join(','), ins.site.id], open);
  const [partyId, setPartyId] = React.useState<number | null>(null);
  const [personId, setPersonId] = React.useState<number | null>(null);
  const [personName, setPersonName] = React.useState('');
  const [designation, setDesignation] = React.useState('');
  const [signedAt, setSignedAt] = React.useState('');
  const [proof, setProof] = React.useState<QsPhoto[]>([]);
  const [remark, setRemark] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const party = useAsync(() => (partyId ? parties.get(partyId) : Promise.resolve(null)), [partyId], open);
  const people = (party.data?.id === partyId ? party.data?.people : []) || [];

  React.useEffect(() => {
    if (!open) return;
    setPartyId(null); setPersonId(null); setPersonName(''); setDesignation(''); setSignedAt(toLocalInput(new Date())); setProof([]); setRemark('');
    setErrors({}); setGeneral('');
  }, [open]);
  React.useEffect(() => { if (open && !partyId && list.data?.length === 1) setPartyId(list.data[0].id); }, [open, partyId, list.data]);

  const clear = (...k: string[]) => setErrors((e) => dropErrors(e, ...k));
  const proofRule = ins.stage.proof;
  const proofLabel = proofRule === 'pdf' ? 'Signed PDF' : proofRule === 'photo' ? 'Photo of the signed page' : 'Photo of the signed page, or the PDF';
  const who = ins.stage.signoff_tags.length ? SIGNER_TAGS.filter((t) => ins.stage.signoff_tags.includes(t.value)).map((t) => t.label.toLowerCase()).join(', ') : 'any party';

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    if (!partyId) e.party_id = 'Pick who signed';
    if (!personId && !personName.trim()) e.person_name = 'Write the name of the person who signed';
    if (!proof.length) e.proof = proofRule === 'pdf' ? 'Add the signed PDF' : 'Add a photo of the signed page';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { place: at } = await place.take();
      const out = await api.signoff(ins.id, {
        party_id: partyId!, ...(personId ? { person_id: personId } : { person_name: personName.trim() }), designation: designation.trim() || null,
        signed_at: fromLocalInput(signedAt), proof: toPhotos(proof), remark: remark.trim() || null, ...at,
      });
      showSuccess('Sign-off recorded');
      onDone(out);
    } catch (err) {
      const f = fieldErrorsOf(err);
      setErrors(f.fields); setGeneral(f.general);
    } finally { setBusy(false); }
  }

  const rest = general || otherErrors(errors, (k) => ['party_id', 'person_id', 'person_name', 'designation', 'signed_at', 'proof', 'remark'].includes(k));

  return (
    <Drawer open={open} onClose={onClose} title="Record sign-off" maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={save} loading={busy}>Save sign-off</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        <p className="text-xs text-fg-muted">You record it for them. {ins.number} · {ins.stage.name} · {ins.place.label || ins.site.name}</p>
        <Field label="Company that signed" required error={errors.party_id} hint={`Signs this stage: ${who}.`}>
          {list.loading && !list.data ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
            : list.error ? <p className="text-xs text-[var(--tt-danger)]">{list.error}</p>
              : list.data?.length ? (
                <PickOne<number> label="Company that signed" value={partyId} error={errors.party_id} many={10} placeholder="Pick the company"
                  options={list.data.map((p) => ({ value: p.id, label: p.name }))} onChange={(v) => { setPartyId(v); setPersonId(null); setPersonName(''); setDesignation(''); clear('party_id', 'person_name'); }} />
              ) : <p className="text-xs text-fg-muted">No company of this kind yet. Add it in BMS settings › Parties.</p>}
        </Field>

        {partyId && (
          <Field label="Who signed" required error={errors.person_name || errors.person_id}>
            <div className="space-y-2">
              {party.loading && !people.length ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" /> : people.length > 0 && (
                <PickOne<number> label="Who signed" value={personId} error={errors.person_name} many={10} placeholder="Pick the person"
                  options={people.filter((p) => p.id).map((p) => ({ value: p.id!, label: p.designation ? `${p.name} · ${p.designation}` : p.name }))}
                  onChange={(v) => { setPersonId(v); setPersonName(''); setDesignation(people.find((p) => p.id === v)?.designation || ''); clear('person_name', 'person_id'); }} />
              )}
              <input value={personName} maxLength={150} onChange={(e) => { setPersonName(e.target.value); setPersonId(null); clear('person_name', 'person_id'); }}
                aria-label="Name of the person who signed" placeholder={people.length ? 'Someone else: type the name' : 'Name of the person who signed'} className={inputCls(errors.person_name)} />
            </div>
          </Field>
        )}
        {partyId && !personId && (
          <Field label="Their designation" error={errors.designation}>
            <input value={designation} maxLength={100} onChange={(e) => setDesignation(e.target.value)} aria-label="Designation" placeholder="e.g. PMC engineer" className={inputCls(errors.designation)} />
          </Field>
        )}

        <Field label={proofLabel} required error={errors.proof}>
          <PhotoPicker value={proof} max={4} upload={upload} accept={PROOF_ACCEPT[proofRule]} label={proofRule === 'pdf' ? 'Add PDF' : 'Add photo'}
            error={errors.proof} ariaLabel={proofLabel} onChange={(v) => { setProof(v); clear('proof'); }} />
        </Field>
        <Field label="Signed at" error={errors.signed_at}>
          <input type="datetime-local" value={signedAt} onChange={(e) => { setSignedAt(e.target.value); clear('signed_at'); }} aria-label="Signed at" className={`${inputCls(errors.signed_at)} sm:max-w-xs`} />
        </Field>
        <More open={Boolean(errors.remark)}>
          <Field label="Their remark" error={errors.remark}>
            <textarea rows={2} maxLength={1000} value={remark} onChange={(e) => setRemark(e.target.value)} aria-label="Their remark" className={areaCls(errors.remark)} />
          </Field>
        </More>
      </div>
    </Drawer>
  );
}
