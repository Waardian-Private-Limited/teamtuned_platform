'use client';

import React, { useMemo, useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField, TextField } from '@/components/ui/FormControls';
import { showSuccess } from '@/lib/toast';
import * as api from '../../api/labour.api';
import { useCatalog, useContractorOptions, useLabourSettings } from '../../hooks/useLabourLists';
import type { LabourerDetail } from '../../types/labour.types';
import { placeError } from '../../utils/errors';
import { daysAgo, today } from '../../utils/format';
import { suppliedCategories, supplies } from '../../utils/trades';
import { FormError, primaryBtn, secondaryBtn } from '../shared/Primitives';

/**
 * A labourer moves to another contractor at the same site (a labourer belongs to one site: working at another site means
 * registering there as a new labourer). Asks the new contractor and the date it applies from; the category and
 * subcategory start as the labourer's own (kept when the new contractor supplies that trade). Attendance from that date
 * moves to the new contractor and is logged (PUT /labourers/:id with moveFrom).
 */
export function ChangeContractorDialog({ labourer, onClose, onSaved }: { labourer: LabourerDetail; onClose: () => void; onSaved: () => void }) {
  const contractors = useContractorOptions(labourer.contractorId);
  const { categories } = useCatalog();
  const settings = useLabourSettings();
  const maxBack = settings?.regularization.maxBackDays ?? 31;
  // Contractors that work at the labourer's site (none listed = every site).
  const here = useMemo(() => contractors.filter((c) => !c.siteIds?.length || (labourer.siteId !== null && c.siteIds.includes(labourer.siteId))), [contractors, labourer.siteId]);
  const [contractorId, setContractorId] = useState<number | null>(null);
  const [categoryId, setCategoryId] = useState<number | null>(labourer.categoryId);
  const [subcategoryId, setSubcategoryId] = useState<number | null>(labourer.subcategoryId);
  const [from, setFrom] = useState(today());
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');
  const [busy, setBusy] = useState(false);

  const picked = here.find((c) => c.value === contractorId);
  const cats = suppliedCategories(categories.filter((c) => c.isActive || c.id === categoryId), picked?.trades);
  const subs = (cats.find((c) => c.id === categoryId)?.subcategories || []).filter((s) => s.isActive || s.id === subcategoryId);

  const pickContractor = (id: number | null) => {
    setContractorId(id);
    setErrors({});
    // Keep the labourer's trade when the new contractor supplies it; otherwise ask again.
    const trades = here.find((c) => c.value === id)?.trades;
    if (!supplies(trades, categoryId, subcategoryId)) {
      const keepCategory = supplies(trades, categoryId, null) || (trades || []).some((t) => t.categoryId === categoryId);
      if (!keepCategory) setCategoryId(null);
      setSubcategoryId(null);
    }
  };

  const save = async () => {
    const e: Record<string, string> = {};
    if (!contractorId) e.contractorId = 'Choose the new contractor';
    if (!categoryId) e.categoryId = 'Choose a category';
    if (subs.length > 0 && !subcategoryId) e.subcategoryId = 'Choose a subcategory';
    if (!from) e.moveFrom = 'Choose the date';
    else if (from > today() || from < daysAgo(maxBack)) e.moveFrom = `Choose a date from the last ${maxBack} days up to today`;
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    try {
      await api.updateLabourer(labourer.id, {
        contractorId: contractorId as number, categoryId, subcategoryId,
        moveFrom: from, moveReason: reason.trim() || `Contractor changed to ${picked?.label || ''}`.trim(),
      });
      showSuccess(`${labourer.code} now works under ${picked?.label}`);
      onSaved();
    } catch (err) {
      const p = placeError(err);
      setErrors(p.fields);
      setFormError(p.form);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={`Change contractor · ${labourer.code}`} maxWidthClassName="max-w-lg"
      footer={<><button type="button" className={secondaryBtn} onClick={onClose}>Cancel</button><button type="button" disabled={busy} className={primaryBtn} onClick={save}>{busy ? 'Saving…' : 'Change contractor'}</button></>}>
      <div className="space-y-4">
        <p className="text-xs text-fg-muted">
          Same site ({labourer.siteName || 'their site'}), now under {labourer.contractorName || 'no contractor'}. To work at another site they are registered there as a new labourer.
        </p>
        <SelectField label="New contractor" required numeric value={contractorId} options={here.map((c) => ({ value: c.value, label: c.label }))}
          error={errors.contractorId} hint={here.length ? undefined : 'No other active contractor works at this site.'} onChange={pickContractor} />
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Category" required numeric value={categoryId} options={cats.map((c) => ({ value: c.id, label: c.name }))}
            error={errors.categoryId} onChange={(v) => { setCategoryId(v); setSubcategoryId(null); setErrors({}); }} />
          <SelectField label="Subcategory" required={subs.length > 0} numeric value={subcategoryId} disabled={!categoryId || subs.length === 0}
            options={subs.map((s) => ({ value: s.id, label: s.name }))} error={errors.subcategoryId} onChange={(v) => { setSubcategoryId(v); setErrors({}); }} />
        </div>
        <TextField label="Effective from" type="date" value={from} min={daysAgo(maxBack)} max={today()} error={errors.moveFrom}
          hint="Attendance from this date moves to the new contractor and is paid at its rates." onChange={(v) => { setFrom(v); setErrors({}); }} />
        <TextField label="Reason (optional)" value={reason} maxLength={255} onChange={setReason} />
        <FormError message={formError} />
      </div>
    </Dialog>
  );
}
