'use client';

import React, { useState } from 'react';
import { Dialog } from '@/components/ui/Dialog';
import { SelectField } from '@/components/ui/FormControls';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import type { FilterOption } from '@/components/ui/SearchableFilterDropdown';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import { showSuccess } from '@/lib/toast';
import * as api from '../../api/labour.api';
import { placeError } from '../../utils/errors';
import { SiteMultiSelect } from '../shared/FormBits';
import { FormError, primaryBtn, secondaryBtn } from '../shared/Primitives';

type Status = NonNullable<api.ContractorExportRequest['status']>;
const STATUSES: Array<{ value: Status; label: string }> = [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'merged', label: 'Merged' }];

/**
 * Contractor list as Excel, site by site (Sr No, legal name, contact person, phone, labourers at the site). `sites` is
 * what the user reaches: every site for admins, else their assigned sites; "All" means all of those. The file is built in
 * the background and lands in the Download Centre.
 */
export function ContractorExportDialog({ sites, allSites, defaults, onClose }: {
  sites: FilterOption[]; allSites: boolean; defaults: { siteId: number | null; status: string }; onClose: () => void;
}) {
  const { track } = useDownloadCenter();
  const [mode, setMode] = useState<'all' | 'selected'>(defaults.siteId ? 'selected' : 'all');
  const [siteIds, setSiteIds] = useState<number[]>(defaults.siteId ? [defaults.siteId] : []);
  const [status, setStatus] = useState<Status | null>(STATUSES.some((s) => s.value === defaults.status) ? (defaults.status as Status) : null);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState('');

  const submit = async () => {
    setErrors({});
    setFormError('');
    if (mode === 'selected' && !siteIds.length) { setErrors({ siteIds: 'Choose at least one site' }); return; }
    setBusy(true);
    try {
      track(await api.exportContractors({ siteIds: mode === 'selected' ? siteIds : [], status }));
      showSuccess('The contractor list is being prepared. Find it in Downloads.');
      onClose();
    } catch (err) {
      const p = placeError(err, (f) => f === 'siteIds' && mode === 'selected');
      setErrors(p.fields);
      setFormError(p.form);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Export contractors" maxWidthClassName="max-w-lg"
      footer={<><button type="button" className={secondaryBtn} onClick={onClose}>Cancel</button><button type="button" disabled={busy} className={primaryBtn} onClick={submit}>{busy ? 'Queuing…' : 'Export'}</button></>}>
      <div className="space-y-4">
        <SegmentedControl options={[{ value: 'all' as const, label: allSites ? 'All sites' : 'All my sites' }, { value: 'selected' as const, label: 'Selected sites' }]}
          value={mode} onChange={(v) => { setMode(v); setErrors({}); }} fitText />
        {mode === 'selected' && <SiteMultiSelect options={sites} value={siteIds} onChange={(v) => { setSiteIds(v); setErrors({}); }} error={errors.siteIds} />}
        <SelectField<Status> label="Status" value={status} placeholder="Active and inactive" options={STATUSES} onChange={setStatus} />
        <p className="text-xs text-fg-muted">Excel file, site by site: Sr No, legal name, contact person, phone and the number of active labourers at each site.</p>
        <FormError message={formError} />
      </div>
    </Dialog>
  );
}
