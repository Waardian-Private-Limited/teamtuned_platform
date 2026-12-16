'use client';

import React from 'react';
import { Copy, Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, IconBtn, PageHead, Panel, Table, td } from '@/features/performance/components/ui';
import { Field } from '@/features/quality-safety/components/parts';
import { meta as poursMeta } from '../../api/concrete.api';
import * as api from '../../api/materials.api';
import type { Material, Norm, NormBasis, Norms } from '../../api/materials.api';
import { numOrNull, pctText, qtyText } from '../../constants/commercial.constants';
import { BASIS_LABEL } from '../../constants/materials.constants';
import { NumInput, numStr, Tag, useUrlState } from '../commercial/parts';
import { dropErrors, otherErrors, PickOne } from '../ui';

/** A norm row as the form holds it. `id` is local, for React keys only. */
interface Row { id: number; material_id: number | null; basis: NormBasis; grade: string | null; boq_item_id: number | null; qty: string; wastage: string }

let seq = 0;
const toRow = (n: Norm): Row => ({
  id: (seq += 1), material_id: n.material_id, basis: n.basis, grade: n.basis === 'pour' ? n.grade || null : null,
  boq_item_id: n.basis === 'boq_item' ? n.boq_item_id || null : null, qty: numStr(n.qty_per_unit), wastage: numStr(n.wastage_pct),
});
const toNorm = (r: Row): Norm => ({
  material_id: r.material_id || 0, basis: r.basis, grade: r.basis === 'pour' ? r.grade || '' : '', boq_item_id: r.basis === 'boq_item' ? r.boq_item_id || 0 : 0,
  qty_per_unit: numOrNull(r.qty) ?? 0, wastage_pct: numOrNull(r.wastage),
});
const keyOf = (n: { material_id: number | null; basis: NormBasis; grade: string | null; boq_item_id: number | null }) =>
  `${n.material_id}|${n.basis}|${n.basis === 'pour' ? n.grade || '' : ''}|${n.basis === 'boq_item' ? n.boq_item_id || 0 : 0}`;

/** "M20 site-mix concrete" or "2.1 · RCC slab (m³)". */
function workText(n: Pick<Norm, 'basis' | 'grade' | 'boq_item_id'>, data: Norms) {
  if (n.basis === 'pour') return `${n.grade || '—'} site-mix concrete`;
  const b = data.boq_items.find((i) => i.id === n.boq_item_id);
  return b ? `${b.code} · ${b.description}` : 'BOQ item';
}
const perText = (n: Pick<Norm, 'basis' | 'boq_item_id'>, data: Norms) =>
  (n.basis === 'pour' ? 'm³' : data.boq_items.find((i) => i.id === n.boq_item_id)?.unit || 'unit');

/** One editable norm. */
function NormRow({ row, i, data, grades, materials, site, errors, onChange, onRemove }: {
  row: Row; i: number; data: Norms; grades: string[]; materials: Material[]; site: boolean; errors: Record<string, string>;
  onChange: (p: Partial<Row>, ...keys: string[]) => void; onRemove: () => void;
}) {
  const m = materials.find((x) => x.id === row.material_id);
  const e = (k: string) => errors[`norms.${i}.${k}`];
  const per = row.basis === 'pour' ? 'm³' : data.boq_items.find((b) => b.id === row.boq_item_id)?.unit || 'unit';
  return (
    <li className="rounded-lg border border-line p-3">
      <div className="flex items-start gap-2">
        <div className="grid min-w-0 flex-1 gap-3 md:grid-cols-2 xl:grid-cols-[1.3fr_1.2fr_1.3fr_0.9fr_0.8fr]">
          <Field label="Material" required error={e('material_id')}>
            <PickOne<number> label="Material" value={row.material_id} error={e('material_id')} many={0} placeholder="Pick the material"
              options={materials.map((x) => ({ value: x.id, label: `${x.name} (${x.unit})` }))} onChange={(v) => onChange({ material_id: v }, 'material_id')} />
          </Field>
          <Field label="Counted" error={e('basis')}>
            {site ? (
              <PickOne<NormBasis> label="Counted" value={row.basis} many={0}
                options={[{ value: 'pour', label: BASIS_LABEL.pour }, { value: 'boq_item', label: BASIS_LABEL.boq_item }]}
                onChange={(v) => onChange({ basis: v }, 'basis', 'grade', 'boq_item_id')} />
            ) : <p className="flex h-10 items-center text-xs text-fg sm:text-[13px]">{BASIS_LABEL.pour}</p>}
          </Field>
          {row.basis === 'pour' ? (
            <Field label="Concrete grade" required error={e('grade')}>
              <PickOne<string> label="Concrete grade" value={row.grade} error={e('grade')} many={0} placeholder="Pick the grade"
                options={grades.map((g) => ({ value: g, label: g }))} onChange={(v) => onChange({ grade: v }, 'grade')} />
            </Field>
          ) : (
            <Field label="BOQ item" required error={e('boq_item_id')}>
              {data.boq_items.length ? (
                <PickOne<number> label="BOQ item" value={row.boq_item_id} error={e('boq_item_id')} many={0} placeholder="Pick the BOQ item"
                  options={data.boq_items.map((b) => ({ value: b.id, label: `${b.code} · ${b.description} (${b.unit})` }))} onChange={(v) => onChange({ boq_item_id: v }, 'boq_item_id')} />
              ) : <p className="text-xs text-fg-muted">No BOQ items at this site.</p>}
            </Field>
          )}
          <Field label={`${m?.unit || 'Qty'} per ${per}`} required error={e('qty_per_unit')}>
            <NumInput label="Quantity per unit of work" value={row.qty} error={e('qty_per_unit')} suffix={m?.unit} onChange={(v) => onChange({ qty: v }, 'qty_per_unit')} />
          </Field>
          <Field label="Wastage" error={e('wastage_pct')}>
            <NumInput label="Allowed wastage" value={row.wastage} error={e('wastage_pct')} suffix="%" placeholder={m ? String(m.wastage_pct) : ''} onChange={(v) => onChange({ wastage: v }, 'wastage_pct')} />
          </Field>
        </div>
        <div className="mt-6"><IconBtn label="Remove norm" onClick={onRemove}><Trash2 className="h-4 w-4" /></IconBtn></div>
      </div>
    </li>
  );
}

/**
 * How much material a unit of work takes. Whole company: per m³ of site-mix concrete of a grade. A site: its own rows
 * (also per unit of a BOQ item) over the company's; the company rows it uses show below them. Save replaces that scope.
 */
export function NormsPage() {
  const [url, setUrl] = useUrlState(['site']);
  const siteId = Number(url.site) || 0;
  const pm = useAsync(() => poursMeta(), []);
  const load = useAsync(async () => ({ siteId, data: await api.norms(siteId || null) }), [siteId]);
  const data = load.data?.siteId === siteId ? load.data.data : null;
  const [rows, setRows] = React.useState<Row[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const fill = React.useCallback((d: Norms) => { setRows((d.site_id ? d.site : d.account).map(toRow)); setErrors({}); setGeneral(''); }, []);
  React.useEffect(() => { if (data) fill(data); }, [data, fill]);

  const sites = pm.data?.sites || [];
  const site = siteId > 0;
  const canEdit = Boolean(data?.can.edit);
  const materials = (data?.materials || []).filter((m) => m.status === 'active' || rows.some((r) => r.material_id === m.id));
  const grades = data?.grades || [];
  const own = new Set(rows.map(keyOf));
  const fromCompany = site && data ? data.account.filter((n) => !own.has(keyOf(n))) : [];
  const overridden = site && data ? new Set(data.account.map(keyOf)) : new Set<string>();
  const matName = (id: number) => data?.materials.find((m) => m.id === id);

  const change = (i: number, p: Partial<Row>, ...keys: string[]) => {
    setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...p } : r)));
    if (keys.length) setErrors((e) => dropErrors(e, ...keys.map((k) => `norms.${i}.${k}`)));
  };
  const add = (r?: Partial<Row>) => setRows((rs) => [...rs, { id: (seq += 1), material_id: null, basis: 'pour', grade: null, boq_item_id: null, qty: '', wastage: '', ...r }]);

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    rows.forEach((r, i) => {
      if (!r.material_id) e[`norms.${i}.material_id`] = 'Pick the material';
      if (r.basis === 'pour' && !r.grade) e[`norms.${i}.grade`] = 'Pick the concrete grade';
      if (r.basis === 'boq_item' && !r.boq_item_id) e[`norms.${i}.boq_item_id`] = 'Pick the BOQ item';
      const q = numOrNull(r.qty);
      if (q === null || !(q > 0)) e[`norms.${i}.qty_per_unit`] = 'How much per unit of work';
      const w = numOrNull(r.wastage);
      if (w !== null && !(w >= 0 && w <= 50)) e[`norms.${i}.wastage_pct`] = 'Allowed wastage: 0 to 50 %';
    });
    const seen = new Map<string, number>();
    rows.forEach((r, i) => { const k = keyOf(r); if (r.material_id && seen.has(k)) e[`norms.${i}.material_id`] = 'This norm is already in the list'; seen.set(k, i); });
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const out = await api.saveNorms(site ? siteId : null, rows.map(toNorm));
      load.setData({ siteId, data: out });
      showSuccess('Norms saved');
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }
  const rest = general || otherErrors(errors, (k) => /^norms\.\d+\.(material_id|basis|grade|boq_item_id|qty_per_unit|wastage_pct)$/.test(k));

  const scopes = [{ value: 0, label: 'Whole company' }, ...sites.map((s) => ({ value: s.id, label: s.name }))];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-6">
      <PageHead title="Material norms" subtitle="How much material a unit of work takes. Reconciliation checks the store against it."
        actions={data && canEdit && (
          <>
            {rest && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
            <Btn variant="secondary" icon={RotateCcw} onClick={() => fill(data)}>Undo changes</Btn>
            <Btn icon={Save} loading={busy} onClick={() => void save()}>Save</Btn>
          </>
        )}>
        <Field label="Norms for">
          {pm.loading && !pm.data ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
            : <PickOne<number> label="Norms for" value={siteId} many={8} options={scopes} onChange={(v) => setUrl({ site: v || null })} />}
        </Field>
        <p className="text-[11px] text-fg-muted">
          {site ? 'Rows of this site count instead of the same company rows. Do not set both a concrete norm and a BOQ item norm for the same work, or it counts twice.'
            : 'For every site. A site can set its own rows on top.'}
        </p>
      </PageHead>

      {load.error && <p className="text-sm text-[var(--tt-danger)]">{load.error}</p>}
      {!data ? (load.loading && <Panel><div className="p-2"><TableSkeleton rows={6} columns={5} /></div></Panel>) : (
        <>
          <section className="space-y-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-fg sm:text-[13px]">{site ? 'This site' : 'Whole company'} <span className="font-normal text-fg-muted">· {rows.length} norm{rows.length === 1 ? '' : 's'}</span></p>
              {canEdit && <Btn variant="secondary" size="sm" icon={Plus} onClick={() => add()}>Add norm</Btn>}
            </div>
            {!rows.length ? (
              <EmptyState compact title={site ? 'No norms of this site' : 'No norms yet'}
                description={site ? 'This site uses the company norms below.' : 'Add the starter list in BMS settings › Materials, or add norms here.'} />
            ) : canEdit ? (
              <ul className="space-y-2">
                {rows.map((r, i) => (
                  <React.Fragment key={r.id}>
                    <NormRow row={r} i={i} data={data} grades={grades} materials={materials} site={site} errors={errors}
                      onChange={(p, ...k) => change(i, p, ...k)} onRemove={() => { setRows((rs) => rs.filter((_, j) => j !== i)); setErrors({}); }} />
                    {site && overridden.has(keyOf(r)) && <li className="-mt-1 px-1 text-[11px] text-fg-muted">Used instead of the company norm.</li>}
                  </React.Fragment>
                ))}
              </ul>
            ) : (
              <div className="-mx-3 sm:-mx-4">
                <Table minWidth={760} head={[{ label: 'Material' }, { label: 'Work' }, { label: 'Per unit', className: 'w-40 text-right' }, { label: 'Wastage', className: 'w-28 text-right' }]}>
                  {(site ? data.site : data.account).map((n, i) => {
                    const mm = matName(n.material_id);
                    return (
                      <tr key={i}>
                        <td className={td}><span className="font-semibold">{mm?.name || '—'}</span> {site && <Tag strong>This site</Tag>}</td>
                        <td className={td}>{workText(n, data)}</td>
                        <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{qtyText(n.qty_per_unit)} {mm?.unit} / {perText(n, data)}</td>
                        <td className={cx(td, 'text-right tabular-nums')}>{n.wastage_pct === null ? <span className="text-fg-muted">{pctText(mm?.wastage_pct)}</span> : pctText(n.wastage_pct)}</td>
                      </tr>
                    );
                  })}
                </Table>
              </div>
            )}
          </section>

          {site && (
            <section className="space-y-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
              <p className="text-xs font-semibold text-fg sm:text-[13px]">From the company <span className="font-normal text-fg-muted">· used at this site too</span></p>
              {!fromCompany.length ? <p className="text-xs text-fg-muted">None.</p> : (
                <div className="-mx-3 sm:-mx-4">
                  <Table minWidth={760} head={[
                    { label: 'Material' }, { label: 'Work' }, { label: 'Per unit', className: 'w-40 text-right' }, { label: 'Wastage', className: 'w-28 text-right' },
                    { label: '', className: 'w-36' },
                  ]}>
                    {fromCompany.map((n) => {
                      const mm = matName(n.material_id);
                      return (
                        <tr key={keyOf(n)}>
                          <td className={td}><span className="font-semibold">{mm?.name || '—'}</span> <Tag>Company</Tag></td>
                          <td className={td}>{workText(n, data)}</td>
                          <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{qtyText(n.qty_per_unit)} {mm?.unit} / m³</td>
                          <td className={cx(td, 'text-right tabular-nums')}>{n.wastage_pct === null ? <span className="text-fg-muted">{pctText(mm?.wastage_pct)}</span> : pctText(n.wastage_pct)}</td>
                          <td className={td}>
                            {canEdit && <Btn variant="ghost" size="sm" icon={Copy} onClick={() => add({ material_id: n.material_id, basis: n.basis, grade: n.grade || null, qty: numStr(n.qty_per_unit), wastage: numStr(n.wastage_pct) })}>Change here</Btn>}
                          </td>
                        </tr>
                      );
                    })}
                  </Table>
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
