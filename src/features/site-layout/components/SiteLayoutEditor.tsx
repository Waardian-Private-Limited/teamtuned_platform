'use client';

import React from 'react';
import { Save, Wand2 } from 'lucide-react';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { getLayout, saveLayout } from '../api/siteLayout.api';
import { fromDrafts, LocationsEditor, toDrafts, type DraftLocation } from './LocationsEditor';
import { QuickSetup } from './QuickSetup';

/**
 * Loads one site's layout, edits it and saves it. Read only for people who cannot change it. `quickSetup` offers the
 * one-time setup from counts (open by itself while the site has no locations).
 */
export function SiteLayoutEditor({ siteId, onSaved, quickSetup = false }: { siteId: number; onSaved?: () => void; quickSetup?: boolean }) {
  const { data, loading, error, setData } = useAsync(() => getLayout(siteId), [siteId]);
  const [drafts, setDrafts] = React.useState<DraftLocation[]>([]);
  const [baseline, setBaseline] = React.useState('');
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [quick, setQuick] = React.useState(false);

  React.useEffect(() => {
    if (!data) return;
    const d = toDrafts(data.layout.locations || []);
    setDrafts(d);
    setBaseline(JSON.stringify(fromDrafts(d)));
    setErrors({});
    setGeneral('');
    setQuick(quickSetup && !d.length);
  }, [data, quickSetup]);

  const dirty = Boolean(data) && JSON.stringify(fromDrafts(drafts)) !== baseline;

  const save = async () => {
    setSaving(true);
    setErrors({});
    setGeneral('');
    try {
      const out = await saveLayout(siteId, fromDrafts(drafts));
      setData(out);
      showSuccess('Site layout saved');
      onSaved?.();
    } catch (e) {
      const f = fieldErrorsOf(e);
      setErrors(f.fields);
      setGeneral(f.general);
    } finally { setSaving(false); }
  };

  if (loading && !data) return <div className="rounded-xl border border-line bg-surface p-4"><TableSkeleton rows={4} columns={3} /></div>;
  if (error) return <p className="text-sm text-[var(--tt-danger)]">{error}</p>;
  if (!data) return null;

  return (
    <div className="space-y-3">
      {quickSetup && data.can_edit && (quick
        ? <QuickSetup existing={drafts} onAdd={(add) => { setDrafts([...drafts, ...add]); setQuick(false); }} onClose={drafts.length ? () => setQuick(false) : undefined} />
        : <div className="flex justify-end"><Btn variant="secondary" size="sm" icon={Wand2} onClick={() => setQuick(true)}>Quick setup</Btn></div>)}
      <LocationsEditor value={drafts} onChange={setDrafts} errors={errors} disabled={!data.can_edit}
        note={`${data.site.name} · towers and areas, with levels and pours. Used by DPR, BMS Quality and Safety, and other site features.`} />
      {general && <p className="text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
      {data.can_edit && (
        <div className="flex justify-end">
          <Btn icon={Save} loading={saving} disabled={!dirty} onClick={save}>Save layout</Btn>
        </div>
      )}
    </div>
  );
}
