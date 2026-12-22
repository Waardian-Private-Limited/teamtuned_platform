'use client';

import { useState } from 'react';
import { Check, Copy, History, Smartphone, Monitor } from 'lucide-react';
import { TunerIcon } from '../shared/TunerIcon';
import { Dialog } from '@/components/ui/Dialog';
import { Drawer } from '@/components/ui/Drawer';
import { messageOf } from '@/lib/api/errors';
import { cx } from '@/theme/tokens';
import * as api from '../../api/dc.api';
import { useAsync } from '../../hooks/useAsync';
import { Btn, Labeled, Pill, inputCls } from '../shared/Ui';
import { FormRenderer } from '../renderer/FormRenderer';
import type { FieldDef, FormSchema, Values } from '../../types/dc.types';

export function PreviewDialog({ open, schema, onClose }: { open: boolean; schema: FormSchema; onClose: () => void }) {
  const [device, setDevice] = useState<'phone' | 'desktop'>('phone');
  const [values, setValues] = useState<Values>({});
  return (
    <Dialog open={open} onClose={onClose} title="Preview" maxWidthClassName="max-w-3xl"
      footer={<Btn onClick={onClose}>Close</Btn>}>
      <div className="mb-4 inline-flex overflow-hidden rounded-lg border border-line">
        {([['phone', Smartphone, 'Phone'], ['desktop', Monitor, 'Desktop']] as const).map(([k, I, l]) => (
          <button key={k} type="button" onClick={() => setDevice(k)} className={cx('flex h-9 items-center gap-1.5 px-3 text-xs font-semibold', device === k ? 'bg-fg text-[var(--tt-on-primary)]' : 'bg-surface text-fg-muted')}><I className="h-4 w-4" />{l}</button>
        ))}
      </div>
      <div className={cx('mx-auto rounded-xl border border-line bg-bg-subtle/40 p-4', device === 'phone' ? 'max-w-[380px]' : 'max-w-none')}>
        <FormRenderer schema={schema} values={values} onChange={setValues} />
      </div>
      <p className="mt-3 text-center text-[11px] text-fg-muted">Nothing here is saved. Uploads and location work for people filling the form.</p>
    </Dialog>
  );
}

export function PublishDialog({ open, onClose, onPublish, hasChanges }: { open: boolean; onClose: () => void; onPublish: (note: string) => Promise<void>; hasChanges: boolean }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try { await onPublish(note); setNote(''); onClose(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Publish a new version"
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} disabled={!hasChanges} onClick={go}>Publish</Btn></>}>
      <p className="mb-4 text-xs text-fg-muted sm:text-sm">Each publish is a new version. Forms already filled keep the version they were filled on. Assignments set to “latest” use the new version from the next run.</p>
      <Labeled label="What changed? (optional)" error={error}>
        <input className={inputCls(Boolean(error))} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Added a helmet check" />
      </Labeled>
    </Dialog>
  );
}

export function VersionsDrawer({ open, formId, currentId, onClose, onRestore }: { open: boolean; formId: number; currentId: number | null; onClose: () => void; onRestore: (versionId: number, no: number) => void }) {
  const { data, loading, error } = useAsync(() => api.formVersions(formId), [formId, open], open);
  const [view, setView] = useState<{ no: number; schema: FormSchema } | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const show = async (id: number, no: number) => { setBusy(id); try { const v = await api.formVersion(formId, id); setView({ no, schema: v.schema }); } finally { setBusy(null); } };
  return (
    <>
      <Drawer open={open} onClose={onClose} title="Versions" maxWidthClassName="sm:max-w-md">
        <div className="p-4 sm:p-6">
          {loading && <p className="text-sm text-fg-muted">Loading…</p>}
          {error && <p className="text-sm text-[var(--tt-danger)]">{error}</p>}
          {data && data.items.length === 0 && <p className="text-sm text-fg-muted">Nothing is published yet.</p>}
          <ul className="space-y-2">
            {data?.items.map((v) => (
              <li key={v.id} className="rounded-lg border border-line p-3">
                <div className="flex items-center justify-between gap-2"><span className="text-sm font-bold text-fg">Version {v.version_no}</span>{v.id === currentId && <Pill label="Live" tone="strong" />}</div>
                <p className="mt-0.5 text-[11px] text-fg-muted">{new Date(v.published_at).toLocaleString()} · {v.field_count} fields · {v.submissions} submission{v.submissions === 1 ? '' : 's'}</p>
                {v.note && <p className="mt-1 text-xs text-fg">{v.note}</p>}
                <div className="mt-2 flex gap-2"><Btn busy={busy === v.id} onClick={() => show(v.id, v.version_no)}>View</Btn><Btn icon={<History className="h-4 w-4" />} onClick={() => onRestore(v.id, v.version_no)}>Restore as draft</Btn></div>
              </li>
            ))}
          </ul>
        </div>
      </Drawer>
      <PreviewDialog open={Boolean(view)} schema={view?.schema || { version: 1, fields: [] }} onClose={() => setView(null)} />
    </>
  );
}

export function TunerDialog({ open, onClose, onUse }: { open: boolean; onClose: () => void; onUse: (r: { name: string; description: string; schema: FormSchema }) => void }) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true); setError('');
    try { onUse(await api.suggestForm(text)); setText(''); onClose(); } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <Dialog open={open} onClose={onClose} title="Build with Tuner"
      footer={<><Btn onClick={onClose}>Cancel</Btn><Btn variant="primary" busy={busy} icon={<TunerIcon />} disabled={text.trim().length < 10} onClick={go}>Build form</Btn></>}>
      <p className="mb-3 text-xs text-fg-muted sm:text-sm">Describe what people should collect. Tuner drafts the fields; you edit them before saving. This replaces the fields now on the canvas.</p>
      <Labeled label="What do you want to collect?" error={error}>
        <textarea rows={5} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Daily site safety audit: PPE check, housekeeping score, photos of any hazard, supervisor sign-off" className={cx(inputCls(Boolean(error)), 'h-auto py-2')} />
      </Labeled>
    </Dialog>
  );
}

type FormJson = { name: string; description: string; schema: FormSchema };

/** Reads pasted form JSON: this dialog's own copy, a dc-form-copy.js export file, a bare schema or a bare field list. */
function readFormJson(text: string): FormJson {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new Error('This is not valid JSON. Paste the whole text you copied.'); }
  const o = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const schema = (Array.isArray(raw) ? { fields: raw } : o.schema && typeof o.schema === 'object' ? o.schema : o) as Record<string, unknown>;
  if (!Array.isArray(schema.fields) || !schema.fields.length) throw new Error('No fields found. Copy the JSON from a form that has fields.');
  return {
    name: typeof o.name === 'string' ? o.name : '',
    description: typeof o.description === 'string' ? o.description : '',
    schema: { version: 1, ...schema, fields: schema.fields as FieldDef[] } as FormSchema,
  };
}

/** Copy this form as JSON, or paste JSON copied from another form (another organization or server) in place of its fields. */
export function JsonDialog({ open, value, canEdit, onClose, onUse }: { open: boolean; value: FormJson; canEdit: boolean; onClose: () => void; onUse: (r: FormJson) => void }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const json = JSON.stringify({ kind: 'teamtuned-dc-form', ...value }, null, 2);
  const close = () => { setText(''); setError(''); setCopied(false); onClose(); };
  const copy = async () => {
    try { await navigator.clipboard.writeText(json); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { setError('The browser blocked copying. Select the text and copy it yourself.'); }
  };
  const use = () => {
    try { onUse(readFormJson(text)); close(); } catch (e) { setError(e instanceof Error ? e.message : 'Could not read the JSON'); }
  };
  return (
    <Dialog open={open} onClose={close} title="Form JSON" maxWidthClassName="max-w-3xl"
      footer={<><Btn onClick={close}>Close</Btn>{canEdit && <Btn variant="primary" disabled={!text.trim()} onClick={use}>Use pasted JSON</Btn>}</>}>
      <div className="space-y-4">
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <p className="text-xs font-semibold text-fg sm:text-sm">This form</p>
            <Btn icon={copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} onClick={() => void copy()}>{copied ? 'Copied' : 'Copy JSON'}</Btn>
          </div>
          <textarea readOnly rows={8} value={json} onFocus={(e) => e.currentTarget.select()} className={cx(inputCls(), 'h-auto py-2 font-mono text-[11px]')} />
          <p className="mt-1 text-[11px] text-fg-muted">Fields on the canvas now, including changes not saved yet. Paste it into a form in another organization or on another server.</p>
        </div>
        {canEdit && (
          <Labeled label="Paste JSON from another form" error={error}>
            <textarea rows={8} value={text} onChange={(e) => { setText(e.target.value); setError(''); }} placeholder='{"kind": "teamtuned-dc-form", "name": "...", "schema": {"fields": [...]}}' className={cx(inputCls(Boolean(error)), 'h-auto py-2 font-mono text-[11px]')} />
          </Labeled>
        )}
        {canEdit && <p className="text-[11px] text-fg-muted">This replaces the fields on the canvas. Nothing is saved until you press Save draft. Sites, people and reference files of the other organization are not copied: check place fields and reference files after pasting.</p>}
      </div>
    </Dialog>
  );
}
