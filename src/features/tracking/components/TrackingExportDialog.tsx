'use client';

import { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import { SubOrgFilter } from '@/features/sub-organizations/components/SubOrgFilter';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { listTrackingPlaces, requestTrackingReport, type TrackingPlaceDto, type TrackingReportRequest } from '../api/tracking.api';
import { todayInput } from '../constants/tracking.constants';
import { useFilterOptions } from '../hooks/useFilterOptions';
import { TimelineEmployeePicker } from './TimelineEmployeePicker';

const VIEWS = [
  { value: 'timeline', label: 'Summary and each person' },
  { value: 'map', label: 'Summary only' },
] as const;

const VIEW_NOTE: Record<TrackingReportRequest['view'], string> = {
  map: 'For directors: who came, who is absent with no check-in, everyone’s route on one map, and each person’s day as one coloured line.',
  timeline: 'The summary, then a page for each person: their route on the map and their whole day step by step.',
};

let placesCache: TrackingPlaceDto[] | null = null;

/** Who and what goes into the location report PDF; it is prepared in the background and lands in Downloads. */
export function TrackingExportDialog({
  open,
  onClose,
  initial,
}: {
  open: boolean;
  onClose: () => void;
  /** The page's current date, view and filters, so the report matches what is on screen. */
  initial: Partial<TrackingReportRequest>;
}) {
  const { track } = useDownloadCenter();
  const { departments } = useFilterOptions();
  const [form, setForm] = useState<TrackingReportRequest>({ view: 'timeline', date: todayInput() });
  const [places, setPlaces] = useState<TrackingPlaceDto[]>(placesCache ?? []);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm({ view: 'timeline', date: todayInput(), ...initial });
    setError('');
    if (placesCache) return;
    listTrackingPlaces()
      .then((r) => {
        placesCache = r.places;
        setPlaces(r.places);
      })
      .catch((err) => setError(messageOf(err)));
    // `initial` is read when the dialog opens, not on every render of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const placeOptions = useMemo(
    () => [...places].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === 'site' ? -1 : 1)).map((p) => ({ value: p.id, label: `${p.name} · ${p.kind === 'site' ? 'Site' : 'Other location'}` })),
    [places]
  );
  const set = (patch: Partial<TrackingReportRequest>) => setForm((f) => ({ ...f, ...patch }));

  const submit = async () => {
    if (!form.date) return setError('Choose a date');
    setBusy(true);
    setError('');
    try {
      track(await requestTrackingReport(form));
      showSuccess('The location report is being prepared. Find it in Downloads.');
      onClose();
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={busy ? () => {} : onClose}
      title="Export location report (PDF)"
      maxWidthClassName="max-w-xl"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={submit} loading={busy}><Download className="mr-1.5 h-4 w-4" />Export</Button>
        </>
      }
    >
      <div className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-fg-muted">
          Date
          <input
            type="date"
            value={form.date}
            max={todayInput()}
            onChange={(e) => set({ date: e.target.value })}
            className="h-9 w-48 rounded-lg border border-line bg-surface px-3 text-sm font-medium text-fg outline-none focus:border-fg"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-fg-muted">Report</span>
          <SegmentedControl options={[...VIEWS]} value={form.view} onChange={(v) => set({ view: v })} />
          <p className="text-xs text-fg-muted">{VIEW_NOTE[form.view]}</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-fg-muted">Who</span>
          <div className="flex flex-wrap items-center gap-2">
            <SubOrgFilter value={form.subOrgId ?? null} onChange={(v) => set({ subOrgId: v })} />
            <SearchableFilterDropdown label="Department" allLabel="All departments" value={form.departmentId} options={departments} onChange={(v) => set({ departmentId: v })} />
            <SearchableFilterDropdown label="Place" allLabel="All sites and other locations" value={form.placeId} options={placeOptions} onChange={(v) => set({ placeId: v })} searchPlaceholder="Find a site or location" />
          </div>
          <p className="text-xs text-fg-muted">A place keeps the people who were there that day (and, for a site, the people whose main site it is).</p>
        </div>

        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-fg-muted">Employee</span>
          <TimelineEmployeePicker selectedId={form.employeeId ?? null} onSelect={(id) => set({ employeeId: id })} />
          {form.employeeId ? (
            <button type="button" onClick={() => set({ employeeId: null })} className="self-start text-xs font-semibold text-fg underline">Everyone instead</button>
          ) : (
            <p className="text-xs text-fg-muted">Leave empty for everyone who matches the filters above.</p>
          )}
        </div>

        {error && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
      </div>
    </Dialog>
  );
}
