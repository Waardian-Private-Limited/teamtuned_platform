'use client';

import React from 'react';
import { Plus, Save, Sparkles } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Drawer } from '@/components/ui/Drawer';
import { EmptyState } from '@/components/ui/EmptyState';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card, Table, td } from '@/features/performance/components/ui';
import { Field, inputCls } from '@/features/quality-safety/components/parts';
import * as api from '../../api/materials.api';
import type { Material, MaterialKind, Need, StoreSettings } from '../../api/materials.api';
import { inr, numOrNull, pctText } from '../../constants/commercial.constants';
import { KIND_LABEL, KINDS, MATERIAL_UNITS } from '../../constants/materials.constants';
import { NumInput, numStr, RupeeInput } from '../commercial/parts';
import { Chips, dropErrors, More, otherErrors, PickOne, SwitchRow } from '../ui';

const NEED: { value: Need; label: string }[] = [{ value: 'optional', label: 'Optional' }, { value: 'required', label: 'Must add' }];

/** Store rules: challan photo, test certificate (for which kinds), days back, stock below zero. */
function StoreSettingsCard() {
  const data = useAsync(() => api.storeSettings(), []);
  const [d, setD] = React.useState<(Omit<StoreSettings, 'backdate_days'> & { days: string }) | null>(null);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => {
    if (data.data) { const { backdate_days: days, ...rest } = data.data.settings; setD({ ...rest, days: String(days) }); }
  }, [data.data]);

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error}</p>;
  if (!d || !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={3} columns={2} /></div>;
  const ro = !data.data.can.setup;
  const patch = (p: Partial<typeof d>, ...keys: string[]) => { setD({ ...d, ...p }); if (keys.length) setErrors((e) => dropErrors(e, ...keys)); };

  async function save() {
    setGeneral('');
    const days = Number(d!.days);
    const e: Record<string, string> = {};
    if (d!.days.trim() === '' || !Number.isInteger(days) || days < 0 || days > 90) e.backdate_days = 'Days back: 0 to 90';
    if (d!.certificate === 'required' && !d!.certificate_kinds.length) e.certificate_kinds = 'Pick at least one kind';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const { days: _days, ...rest } = d!;
      data.setData(await api.saveStoreSettings({ ...rest, backdate_days: days }));
      showSuccess('Store settings saved');
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }
  const rest = general || otherErrors(errors, (k) => ['challan_photo', 'certificate', 'certificate_kinds', 'backdate_days', 'allow_negative_stock'].includes(k));

  return (
    <Card title="Store rules" note="For every site store"
      right={!ro && (
        <div className="flex flex-wrap items-center gap-2">
          {rest && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn icon={Save} loading={busy} onClick={() => void save()}>Save</Btn>
        </div>
      )}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Challan photo when material comes in" error={errors.challan_photo}>
          <PickOne<Need> label="Challan photo" value={d.challan_photo} disabled={ro} options={NEED} onChange={(v) => patch({ challan_photo: v }, 'challan_photo')} />
        </Field>
        <Field label="Days back an entry may be dated" error={errors.backdate_days} hint="People may also void their own entry within these days.">
          <NumInput label="Days back" value={d.days} error={errors.backdate_days} suffix="days" className="sm:max-w-[10rem]" onChange={(v) => !ro && patch({ days: v.replace(/\./g, '') }, 'backdate_days')} />
        </Field>
        <Field label="Test certificate when material comes in" error={errors.certificate}>
          <PickOne<Need> label="Test certificate" value={d.certificate} disabled={ro} options={NEED} onChange={(v) => patch({ certificate: v }, 'certificate', 'certificate_kinds')} />
        </Field>
        {d.certificate === 'required' && (
          <Field label="For these kinds" required error={errors.certificate_kinds}>
            <Chips<MaterialKind> label="Kinds that need a test certificate" value={d.certificate_kinds} disabled={ro} error={errors.certificate_kinds}
              options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} onChange={(v) => patch({ certificate_kinds: v }, 'certificate_kinds')} />
          </Field>
        )}
      </div>
      <SwitchRow label="Allow stock below zero" hint="Off: giving, sending, wasting or a minus count cannot take stock below zero."
        checked={d.allow_negative_stock} disabled={ro} onChange={(v) => patch({ allow_negative_stock: v })} />
    </Card>
  );
}

interface Draft { code: string; name: string; kind: MaterialKind; unit: string; grade: string; wastage: string; rate: string }
const emptyDraft: Draft = { code: '', name: '', kind: 'steel', unit: 'kg', grade: '', wastage: '', rate: '' };
const toDraft = (m: Material): Draft => ({ code: m.code, name: m.name, kind: m.kind, unit: m.unit, grade: m.grade || '', wastage: numStr(m.wastage_pct), rate: numStr(m.recovery_rate) });
const FIELDS = ['code', 'name', 'kind', 'unit', 'grade', 'wastage_pct', 'recovery_rate'];

/** Add or change one material: name, code, kind, unit, grade, allowed wastage, recovery rate. */
function MaterialDrawer({ open, material, onClose, onSaved }: { open: boolean; material: Material | null; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = React.useState<Draft>(emptyDraft);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  React.useEffect(() => { if (open) { setD(material ? toDraft(material) : emptyDraft); setErrors({}); setGeneral(''); } }, [open, material]);
  const set = (p: Partial<Draft>, ...keys: string[]) => { setD((cur) => ({ ...cur, ...p })); if (keys.length) setErrors((e) => dropErrors(e, ...keys)); };

  async function save() {
    setGeneral('');
    const e: Record<string, string> = {};
    if (!d.name.trim()) e.name = 'Write the material name';
    if (!d.code.trim()) e.code = 'Write a short code, like STEEL-12';
    if (!d.unit) e.unit = 'Pick the unit';
    const w = numOrNull(d.wastage);
    if (w !== null && !(w >= 0 && w <= 50)) e.wastage_pct = 'Allowed wastage: 0 to 50 %';
    const r = numOrNull(d.rate);
    if (r !== null && !(r >= 0)) e.recovery_rate = 'Rate per unit, 0 or more';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      const body = { code: d.code.trim(), name: d.name.trim(), kind: d.kind, unit: d.unit, grade: d.grade.trim() || null, wastage_pct: w, recovery_rate: r };
      if (material) await api.updateMaterial(material.id, body); else await api.createMaterial(body);
      showSuccess(material ? 'Saved' : 'Material added');
      onSaved();
    } catch (err) { const f = fieldErrorsOf(err); setErrors(f.fields); setGeneral(f.general); } finally { setBusy(false); }
  }
  const rest = general || otherErrors(errors, (k) => FIELDS.includes(k));

  return (
    <Drawer open={open} onClose={onClose} title={material ? `Change ${material.name}` : 'Add material'} maxWidthClassName="sm:max-w-xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {rest && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn onClick={() => void save()} loading={busy} className="h-10 px-4">Save</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        <Field label="Name" required error={errors.name}>
          <input value={d.name} maxLength={120} onChange={(e) => set({ name: e.target.value }, 'name')} aria-label="Name" placeholder="TMT steel 12 mm" className={inputCls(errors.name)} />
        </Field>
        <Field label="Short code" required error={errors.code} hint="Must be different for each material.">
          <input value={d.code} maxLength={40} onChange={(e) => set({ code: e.target.value.toUpperCase() }, 'code')} aria-label="Short code" placeholder="STEEL-12" className={cx(inputCls(errors.code), 'sm:max-w-xs')} />
        </Field>
        <Field label="Kind" required error={errors.kind}>
          <PickOne<MaterialKind> label="Kind" value={d.kind} options={KINDS.map((k) => ({ value: k, label: KIND_LABEL[k] }))} onChange={(v) => set({ kind: v }, 'kind')} />
        </Field>
        <Field label="Unit" required error={errors.unit}>
          <PickOne<string> label="Unit" value={d.unit} error={errors.unit} options={MATERIAL_UNITS.map((u) => ({ value: u, label: u }))} onChange={(v) => set({ unit: v }, 'unit')} />
        </Field>
        <Field label="Allowed wastage over the norm" error={errors.wastage_pct} hint="Blank = 0 %.">
          <NumInput label="Allowed wastage" value={d.wastage} error={errors.wastage_pct} suffix="%" placeholder="3" className="sm:max-w-[10rem]" onChange={(v) => set({ wastage: v }, 'wastage_pct')} />
        </Field>
        <Field label={`Recovery rate per ${d.unit || 'unit'}`} error={errors.recovery_rate} hint="Charged to a contractor for each extra unit used over the norm.">
          <RupeeInput label="Recovery rate" value={d.rate} error={errors.recovery_rate} className="sm:max-w-[12rem]" onChange={(v) => set({ rate: v }, 'recovery_rate')} />
        </Field>
        <More open={Boolean(errors.grade) || Boolean(d.grade)}>
          <Field label={d.kind === 'rmc' ? 'Concrete grade' : d.kind === 'steel' ? 'Bar size' : 'Grade'} error={errors.grade} hint={d.kind === 'rmc' ? 'Like M25. Matches the pour grade.' : 'Like 12MM.'}>
            <input value={d.grade} maxLength={20} onChange={(e) => set({ grade: e.target.value.toUpperCase() }, 'grade')} aria-label="Grade" placeholder={d.kind === 'rmc' ? 'M25' : '12MM'} className={cx(inputCls(errors.grade), 'sm:max-w-[10rem]')} />
          </Field>
        </More>
      </div>
    </Drawer>
  );
}

/** The materials list (add, change, remove, bring back, add the starter list) and the store rules. BMS setup only. */
export function MaterialsTab() {
  const [removed, setRemoved] = React.useState(false);
  const list = useAsync(() => api.materials({ removed }), [removed]);
  const [editing, setEditing] = React.useState<{ m: Material | null } | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const [adding, setAdding] = React.useState(false);
  const canSetup = Boolean(list.data?.can.setup);
  const items = list.data?.items || [];

  async function starter() {
    setAdding(true);
    try {
      const r = await api.installLibrary();
      showSuccess(r.added ? `${r.added} material${r.added === 1 ? '' : 's'} added` : 'You already have all the starter materials');
      void list.refetch();
    } catch (e) { showError(messageOf(e)); } finally { setAdding(false); }
  }
  function toggle(m: Material) {
    const next = m.status === 'active' ? 'removed' : 'active';
    setConfirm({
      title: next === 'removed' ? `Remove ${m.name}?` : `Bring back ${m.name}?`,
      body: next === 'removed' ? 'Old entries keep it. It will not be offered on new entries.' : 'It will be offered on new entries again.',
      cta: next === 'removed' ? 'Remove' : 'Bring back', danger: next === 'removed',
      run: async () => { try { await api.setMaterialStatus(m.id, next); void list.refetch(); } catch (e) { showError(messageOf(e)); } },
    });
  }

  return (
    <div className="flex flex-col gap-3">
      <StoreSettingsCard />

      <Card title="Materials" note="What the site store keeps"
        right={(
          <div className="flex flex-wrap items-center gap-2">
            <Switch label="Show removed" checked={removed} onChange={setRemoved} />
            {canSetup && <Btn variant="secondary" icon={Sparkles} loading={adding} onClick={() => void starter()}>Add starter list</Btn>}
            {canSetup && <Btn icon={Plus} onClick={() => setEditing({ m: null })}>Add material</Btn>}
          </div>
        )}>
        {list.error ? <p className="text-sm text-[var(--tt-danger)]">{list.error}</p>
          : list.loading && !list.data ? <TableSkeleton rows={6} columns={6} />
            : !items.length ? (
              <EmptyState compact title={removed ? 'No materials' : 'No materials yet'}
                description={canSetup ? 'Add the starter list (steel, cement, RMC, sand, aggregate, bricks, blocks, diesel) and change it any time.' : undefined}
                action={canSetup ? { label: 'Add starter list', onClick: () => void starter() } : undefined} />
            ) : (
              <div className="-mx-3 sm:-mx-4">
                <Table minWidth={820} head={[
                  { label: 'Material' }, { label: 'Kind', className: 'w-28' }, { label: 'Unit', className: 'w-20' }, { label: 'Grade', className: 'w-24' },
                  { label: 'Wastage', className: 'w-24 text-right' }, { label: 'Recovery rate', className: 'w-32 text-right' }, ...(canSetup ? [{ label: 'In use', className: 'w-20' }] : []),
                ]}>
                  {items.map((m) => (
                    <tr key={m.id} onClick={() => canSetup && setEditing({ m })} className={cx('transition-colors hover:bg-bg-subtle/50', canSetup && 'cursor-pointer', m.status === 'removed' && 'text-fg-muted')}>
                      <td className={td}>
                        <span className={cx('block font-semibold', m.status === 'removed' && 'line-through')}>{m.name}</span>
                        <span className="block text-[11px] text-fg-muted">{m.code}</span>
                      </td>
                      <td className={td}>{KIND_LABEL[m.kind] || m.kind}</td>
                      <td className={td}>{m.unit}</td>
                      <td className={td}>{m.grade || '—'}</td>
                      <td className={cx(td, 'text-right tabular-nums')}>{pctText(m.wastage_pct)}</td>
                      <td className={cx(td, 'whitespace-nowrap text-right tabular-nums')}>{m.recovery_rate ? `${inr(m.recovery_rate)} / ${m.unit}` : '—'}</td>
                      {canSetup && (
                        <td className={td} onClick={(e) => e.stopPropagation()}>
                          <Switch label={`${m.name} in use`} checked={m.status === 'active'} onChange={() => toggle(m)} />
                        </td>
                      )}
                    </tr>
                  ))}
                </Table>
              </div>
            )}
      </Card>

      {canSetup && <MaterialDrawer open={Boolean(editing)} material={editing?.m ?? null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.refetch(); }} />}
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
