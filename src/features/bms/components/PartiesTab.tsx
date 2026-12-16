'use client';

import React from 'react';
import { Check, Download, Plus, Trash2, UserPlus } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Pagination } from '@/components/ui/Pagination';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, SearchBox, Table, td } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../api/parties.api';
import type { Party, PartyBody, PartyRow, PartiesMeta, PartyTag } from '../api/parties.api';

/** Plain words for what a party is to the company. */
export const TAG_LABEL: Record<PartyTag, string> = {
  customer: 'Customer (we bill them)', contractor: 'Contractor (works for us)', consultant: 'Consultant / PMC',
  lab: 'Testing lab', supplier: 'Supplier',
};
export const TAG_SHORT: Record<PartyTag, string> = { customer: 'Customer', contractor: 'Contractor', consultant: 'Consultant', lab: 'Lab', supplier: 'Supplier' };

/** Big tap chips: pick one or more. */
function Chips<T extends string>({ options, value, onChange, label, error }: { options: { value: T; label: string }[]; value: T[]; onChange: (v: T[]) => void; label: string; error?: string }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <button key={o.value} type="button" aria-pressed={on} onClick={() => onChange(on ? value.filter((v) => v !== o.value) : [...value, o.value])}
            className={cx('inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors',
              on ? 'border-fg bg-fg text-bg' : error ? 'border-[var(--tt-danger)] text-fg' : 'border-line text-fg hover:bg-bg-subtle')}>
            {on && <Check className="h-3.5 w-3.5" />}{o.label}
          </button>
        );
      })}
    </div>
  );
}

type Person = { name: string; designation: string; phone: string; email: string };
type Draft = {
  name: string; legal_name: string; tags: PartyTag[]; work_types: string[]; workText: string; phone: string; email: string;
  gstin: string; pan: string; address: string; notes: string; allSites: boolean; sites: number[]; people: Person[];
  /** Labour contractor links per site, kept as they were. */
  links: Record<number, number | null | undefined>;
};

const empty: Draft = {
  name: '', legal_name: '', tags: [], work_types: [], workText: '', phone: '', email: '', gstin: '', pan: '', address: '', notes: '',
  allSites: true, sites: [], people: [], links: {},
};
const toDraft = (p: Party): Draft => ({
  name: p.name, legal_name: p.legal_name || '', tags: p.tags, work_types: p.work_types, workText: '', phone: p.phone || '', email: p.email || '',
  gstin: p.gstin || '', pan: p.pan || '', address: p.address || '', notes: p.notes || '', allSites: p.sites.length === 0,
  sites: p.sites.map((s) => s.site_id), links: Object.fromEntries(p.sites.map((s) => [s.site_id, s.labour_contractor_id])),
  people: p.people.map((x) => ({ name: x.name, designation: x.designation || '', phone: x.phone || '', email: x.email || '' })),
});
const body = (d: Draft): PartyBody => ({
  name: d.name.trim(), legal_name: d.legal_name.trim() || null, tags: d.tags,
  work_types: [...d.work_types, ...d.workText.split(',').map((s) => s.trim()).filter(Boolean)],
  phone: d.phone.trim() || null, email: d.email.trim() || null, gstin: d.gstin.trim() || null, pan: d.pan.trim() || null,
  address: d.address.trim() || null, notes: d.notes.trim() || null,
  sites: d.allSites ? [] : d.sites.map((id) => ({ site_id: id, labour_contractor_id: d.links[id] ?? null })),
  people: d.people.filter((p) => p.name.trim() || p.phone.trim()).map((p) => ({ name: p.name.trim(), designation: p.designation.trim() || null, phone: p.phone.trim() || null, email: p.email.trim() || null })),
});

/** Add or change one party: who they are, what they are to us, where they work, who signs for them. */
function PartyDrawer({ open, partyId, meta, onClose, onSaved }: { open: boolean; partyId: number | null; meta: PartiesMeta; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = React.useState<Draft>(empty);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [more, setMore] = React.useState(false);
  const loaded = useAsync(() => (open && partyId ? api.get(partyId) : Promise.resolve(null)), [open, partyId]);
  React.useEffect(() => {
    if (!open) return;
    setErrors({}); setGeneral('');
    const p = loaded.data;
    setD(partyId && p ? toDraft(p) : empty);
    setMore(Boolean(p && (p.gstin || p.pan || p.address || p.legal_name || p.notes)));
  }, [open, partyId, loaded.data]);
  const set = (patch: Partial<Draft>) => setD((cur) => ({ ...cur, ...patch }));
  const setPerson = (i: number, patch: Partial<Person>) => set({ people: d.people.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const suggestions = meta.work_types.filter((w) => !d.work_types.some((x) => x.toLowerCase() === w.toLowerCase()));

  async function save() {
    setBusy(true); setErrors({}); setGeneral('');
    try {
      const b = body(d);
      if (partyId) await api.update(partyId, b); else await api.create(b);
      showSuccess(partyId ? 'Saved' : 'Party added');
      onSaved();
    } catch (err) {
      const e = fieldErrorsOf(err);
      setErrors(e.fields); setGeneral(e.general);
      if (['gstin', 'pan', 'legal_name', 'address'].some((k) => e.fields[k])) setMore(true);
    } finally { setBusy(false); }
  }

  const waiting = Boolean(partyId) && loaded.loading && !loaded.data;
  return (
    <Drawer open={open} onClose={onClose} title={partyId ? 'Change party' : 'Add party'} maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex items-center justify-end gap-2">
          {general && <p className="mr-auto text-xs text-[var(--tt-danger)]">{general}</p>}
          <Btn variant="secondary" onClick={onClose}>Cancel</Btn>
          <Btn onClick={save} loading={busy} disabled={waiting}>Save</Btn>
        </div>
      )}>
      {waiting ? <TableSkeleton rows={5} columns={1} /> : loaded.error ? <p className="text-sm text-[var(--tt-danger)]">{loaded.error}</p> : (
        <div className="flex flex-col gap-4">
          <Field label="Company name" required error={errors.name}>
            <input value={d.name} onChange={(e) => set({ name: e.target.value })} aria-label="Company name" placeholder="Shree Steel Works" className={inputCls(errors.name)} />
          </Field>
          <Field label="What are they to you?" required error={errors.tags} hint="Pick one or more.">
            <Chips label="What are they to you" error={errors.tags} value={d.tags} onChange={(tags) => set({ tags })}
              options={meta.tags.map((t) => ({ value: t, label: TAG_LABEL[t] }))} />
          </Field>
          <Field label="Work they do" hint="Tap to add. Checks, measurements and bills of this work will name them.">
            <div className="flex flex-col gap-2">
              {d.work_types.length > 0 && (
                <Chips label="Work they do" value={d.work_types} onChange={(work_types) => set({ work_types })}
                  options={d.work_types.map((w) => ({ value: w, label: w }))} />
              )}
              {suggestions.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {suggestions.map((w) => (
                    <button key={w} type="button" onClick={() => set({ work_types: [...d.work_types, w] })}
                      className="inline-flex min-h-8 items-center gap-1 rounded-full border border-dashed border-line px-2.5 text-xs text-fg-muted hover:bg-bg-subtle hover:text-fg">
                      <Plus className="h-3 w-3" />{w}
                    </button>
                  ))}
                </div>
              )}
              <input value={d.workText} onChange={(e) => set({ workText: e.target.value })} aria-label="Other work" placeholder="Other work (optional): Glazing, Façade" className={inputCls()} />
            </div>
          </Field>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Phone" error={errors.phone}>
              <input value={d.phone} onChange={(e) => set({ phone: e.target.value })} inputMode="tel" aria-label="Phone" className={inputCls(errors.phone)} />
            </Field>
            <Field label="Email" error={errors.email}>
              <input value={d.email} onChange={(e) => set({ email: e.target.value })} inputMode="email" aria-label="Email" className={inputCls(errors.email)} />
            </Field>
          </div>

          <Field label="Sites they work at" error={Object.entries(errors).find(([k]) => k.startsWith('sites'))?.[1]}>
            <div className="flex flex-col gap-2">
              <Switch label="All sites" checked={d.allSites} onChange={(allSites) => set({ allSites })} />
              {!d.allSites && (
                meta.sites.length ? (
                  <Chips label="Sites" value={d.sites.map(String)} onChange={(v) => set({ sites: v.map(Number) })}
                    options={meta.sites.map((s) => ({ value: String(s.id), label: s.name }))} />
                ) : <p className="text-xs text-fg-muted">No sites yet.</p>
              )}
            </div>
          </Field>

          <Field label="Their people who sign" hint="Engineers or supervisors who sign checks and bills on paper. They do not log in.">
            <div className="flex flex-col gap-2">
              {d.people.map((p, i) => (
                <div key={i} className="grid grid-cols-[1fr_1fr_auto] gap-2 rounded-lg border border-line p-2 sm:grid-cols-[1.2fr_1fr_1fr_auto]">
                  <input value={p.name} onChange={(e) => setPerson(i, { name: e.target.value })} aria-label="Name" placeholder="Name" className={inputCls(errors[`people.${i}.name`])} />
                  <input value={p.designation} onChange={(e) => setPerson(i, { designation: e.target.value })} aria-label="Role" placeholder="Role: Site engineer" className={inputCls()} />
                  <input value={p.phone} onChange={(e) => setPerson(i, { phone: e.target.value })} aria-label="Phone" placeholder="Phone" inputMode="tel" className={cx(inputCls(errors[`people.${i}.phone`]), 'col-span-2 sm:col-span-1')} />
                  <button type="button" aria-label="Remove person" onClick={() => set({ people: d.people.filter((_, j) => j !== i) })}
                    className="row-start-1 col-start-3 flex h-10 w-10 items-center justify-center rounded-lg text-fg-muted hover:bg-bg-subtle hover:text-fg sm:col-start-4">
                    <Trash2 className="h-4 w-4" />
                  </button>
                  {(errors[`people.${i}.name`] || errors[`people.${i}.phone`]) && (
                    <p className="col-span-full text-[11px] text-[var(--tt-danger)]">{errors[`people.${i}.name`] || errors[`people.${i}.phone`]}</p>
                  )}
                </div>
              ))}
              <Btn variant="secondary" size="sm" icon={UserPlus} onClick={() => set({ people: [...d.people, { name: '', designation: '', phone: '', email: '' }] })} className="self-start">Add person</Btn>
            </div>
          </Field>

          {!more ? (
            <button type="button" onClick={() => setMore(true)} className="self-start text-xs font-semibold text-fg underline underline-offset-2">Add GST, PAN, address</button>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="GSTIN" error={errors.gstin}>
                <input value={d.gstin} onChange={(e) => set({ gstin: e.target.value.toUpperCase() })} aria-label="GSTIN" placeholder="27ABCDE1234F1Z5" className={inputCls(errors.gstin)} />
              </Field>
              <Field label="PAN" error={errors.pan}>
                <input value={d.pan} onChange={(e) => set({ pan: e.target.value.toUpperCase() })} aria-label="PAN" placeholder="ABCDE1234F" className={inputCls(errors.pan)} />
              </Field>
              <Field label="Legal name (on bills)" error={errors.legal_name} className="sm:col-span-2">
                <input value={d.legal_name} onChange={(e) => set({ legal_name: e.target.value })} aria-label="Legal name" className={inputCls(errors.legal_name)} />
              </Field>
              <Field label="Address" error={errors.address} className="sm:col-span-2">
                <input value={d.address} onChange={(e) => set({ address: e.target.value })} aria-label="Address" className={inputCls(errors.address)} />
              </Field>
              <Field label="Notes" error={errors.notes} className="sm:col-span-2">
                <input value={d.notes} onChange={(e) => set({ notes: e.target.value })} aria-label="Notes" className={inputCls(errors.notes)} />
              </Field>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

/**
 * The party directory: every other company the account works with (customers, contractors, consultants, labs,
 * suppliers). Records name a party as the responsible agency; later phases use them for contracts and bills.
 */
export function PartiesTab() {
  const meta = useAsync(() => api.meta(), []);
  const [q, setQ] = React.useState('');
  const [tag, setTag] = React.useState<PartyTag | 'all'>('all');
  const [status, setStatus] = React.useState<'active' | 'inactive'>('active');
  const [page, setPage] = React.useState(1);
  const [editing, setEditing] = React.useState<{ id: number | null } | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [importing, setImporting] = React.useState(false);
  const rows = useAsync(() => api.list({ q: q.trim() || undefined, tag: tag === 'all' ? null : tag, status, page }), [q, tag, status, page]);
  React.useEffect(() => setPage(1), [q, tag, status]);
  const canSetup = Boolean(meta.data?.can.setup);

  async function bringFromLabour() {
    setImporting(true);
    try {
      const r = await api.importLabour();
      showSuccess(r.added ? `${r.added} contractor${r.added === 1 ? '' : 's'} added` : 'All Labour contractors are already in the list');
      rows.refetch();
    } catch (err) { showError(messageOf(err)); }
    finally { setImporting(false); }
  }

  function toggle(p: PartyRow) {
    const next = p.status === 'active' ? 'inactive' : 'active';
    setConfirm({
      title: next === 'inactive' ? `Stop using ${p.name}?` : `Use ${p.name} again?`,
      body: next === 'inactive' ? 'Old records keep their name. They will not be offered on new records.' : 'They will be offered on new records again.',
      cta: next === 'inactive' ? 'Stop using' : 'Use again',
      danger: next === 'inactive',
      run: async () => {
        try { await api.setStatus(p.id, next); rows.refetch(); } catch (err) { showError(messageOf(err)); }
      },
    });
  }

  const data = rows.data;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="min-w-[200px] flex-1"><SearchBox value={q} onChange={setQ} placeholder="Search name, GSTIN or phone" /></div>
        <SegmentedControl<PartyTag | 'all'> fitText value={tag} onChange={setTag}
          options={[{ value: 'all', label: 'All' }, ...(meta.data?.tags || []).map((t) => ({ value: t, label: TAG_SHORT[t] }))]} />
        <SegmentedControl<'active' | 'inactive'> fitText value={status} onChange={setStatus}
          options={[{ value: 'active', label: 'In use' }, { value: 'inactive', label: 'Stopped' }]} />
        {canSetup && (
          <>
            <Btn variant="secondary" icon={Download} loading={importing} onClick={bringFromLabour}>Bring from Labour</Btn>
            <Btn icon={Plus} onClick={() => setEditing({ id: null })}>Add party</Btn>
          </>
        )}
      </div>

      <div className="rounded-xl border border-line bg-surface">
        {rows.error ? <p className="p-4 text-sm text-[var(--tt-danger)]">{rows.error}</p>
          : rows.loading && !data ? <div className="p-2"><TableSkeleton rows={5} columns={4} /></div>
            : !data?.items.length ? (
              <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }}
                title={q || tag !== 'all' ? 'No party matches' : status === 'inactive' ? 'Nothing stopped' : 'No parties yet'}
                description={canSetup && !q && tag === 'all' && status === 'active' ? 'Add your customers, contractors, consultants, labs and suppliers once. Then pick them on records.' : undefined} />
            ) : (
              <>
                <Table head={[{ label: 'Name' }, { label: 'What' }, { label: 'Work' }, { label: 'Sites' }, { label: 'Phone' }, ...(canSetup ? [{ label: 'In use', className: 'w-20' }] : [])]} minWidth={720}>
                  {data.items.map((p) => (
                    <tr key={p.id} className={cx('hover:bg-bg-subtle/60', canSetup && 'cursor-pointer')} onClick={() => canSetup && setEditing({ id: p.id })}>
                      <td className={td}>
                        <p className="font-semibold">{p.name}</p>
                        {p.people_count > 0 && <p className="text-[11px] text-fg-muted">{p.people_count} {p.people_count === 1 ? 'person signs' : 'people sign'}</p>}
                      </td>
                      <td className={td}>{p.tags.map((t) => TAG_SHORT[t]).join(', ')}</td>
                      <td className={cx(td, 'max-w-[220px] truncate')} title={p.work_types.join(', ')}>{p.work_types.join(', ') || '—'}</td>
                      <td className={td}>{p.site_count ? `${p.site_count} site${p.site_count === 1 ? '' : 's'}` : 'All sites'}</td>
                      <td className={td}>{p.phone || '—'}</td>
                      {canSetup && (
                        <td className={td} onClick={(e) => e.stopPropagation()}>
                          <Switch label={`${p.name} in use`} checked={p.status === 'active'} onChange={() => toggle(p)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </Table>
                {data.total > data.page_size && (
                  <div className="border-t border-line p-2">
                    <Pagination currentPage={data.page} totalPages={Math.ceil(data.total / data.page_size)} totalItems={data.total} pageSize={data.page_size} onPageChange={setPage} />
                  </div>
                )}
              </>
            )}
      </div>

      {meta.data && (
        <PartyDrawer open={Boolean(editing)} partyId={editing?.id ?? null} meta={meta.data} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); rows.refetch(); }} />
      )}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
