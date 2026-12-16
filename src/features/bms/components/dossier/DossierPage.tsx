'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { ChevronDown, ChevronUp, Download } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { formatDateTime } from '@/lib/datetime';
import { messageOf } from '@/lib/api/errors';
import { showError } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, PageHead } from '@/features/performance/components/ui';
import { Field, StatusPill } from '@/features/quality-safety/components/parts';
import { KIND } from '@/features/quality-safety/constants/qs.constants';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { QsKind, QsStatus } from '@/features/quality-safety/types/qs.types';
import { num, shortDate } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import type { Dossier, DossierInspection } from '../../api/safety.api';
import type { InspectionResult, InspectionStatus } from '../../api/inspections.api';
import type { MeasurementStatus } from '../../api/billing.api';
import type { PourStatus } from '../../api/concrete.api';
import { EVENT_LABEL } from '../../constants/inspections.constants';
import { DOC_RESULT_LABEL } from '../../constants/safety.constants';
import { MeasurementStatusPill, mini, miniHead } from '../billing/parts';
import { Box, PourStatusPill } from '../pours/parts';
import { InspectionStatusPill, PickOne, ResultText } from '../ui';
import { DocStatePill, PermitStatePill, useSitePlaces } from '../safety/parts';

const link = 'font-semibold underline-offset-2 hover:underline';
const dt = (v: string | null) => (v ? formatDateTime(v) : '—');

/** One inspection row with its trail folded under it. */
function InspectionRow({ i, base }: { i: DossierInspection; base: string }) {
  const [open, setOpen] = React.useState(false);
  return (
    <>
      <tr>
        <td className={cx(mini, 'whitespace-nowrap')}><Link href={`${base}/inspections/${i.id}`} className={link}>{i.number}</Link></td>
        <td className={mini}>{i.stage}{i.zone ? <span className="block text-[11px] text-fg-muted">{i.zone}</span> : null}</td>
        <td className={mini}><InspectionStatusPill status={i.status as InspectionStatus} />{i.result && <span className="ml-1.5"><ResultText result={i.result as InspectionResult} /></span>}</td>
        <td className={cx(mini, 'tabular-nums')}>{i.rounds}</td>
        <td className={mini}>{i.raised_by || '—'}<span className="block text-[11px] text-fg-muted">{i.inspector ? `Inspector: ${i.inspector}` : ''}</span></td>
        <td className={cx(mini, 'whitespace-nowrap')}>{dt(i.approved_at)}</td>
        <td className={mini}>
          {i.events.length > 0 && (
            <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="inline-flex items-center gap-1 text-xs font-semibold text-fg underline-offset-2 hover:underline">
              {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}{i.events.length} steps
            </button>
          )}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={7} className="border-b border-line/60 bg-bg-subtle/50 px-3 py-2">
            <ol className="space-y-1.5">
              {i.events.map((e, k) => (
                <li key={k} className="text-xs text-fg">
                  <span className="font-semibold">{EVENT_LABEL[e.type as keyof typeof EVENT_LABEL] || e.type}</span>
                  <span className="text-fg-muted"> · {e.who || 'Someone'} · {dt(e.at)}</span>
                  {e.note && <span className="block whitespace-pre-wrap text-fg-muted">{e.note}</span>}
                </li>
              ))}
            </ol>
          </td>
        </tr>
      )}
    </>
  );
}

function Grid({ head, children }: { head: string[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse">
        <thead><tr>{head.map((h) => <th key={h} className={miniHead}>{h}</th>)}</tr></thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  );
}

const none = (what: string) => <p className="text-xs text-fg-muted">No {what} here.</p>;

/** Everything recorded at the place: inspections, pours, records, permits, documents and (when allowed) measurements. */
function DossierView({ d, base }: { d: Dossier; base: string }) {
  return (
    <div className="flex flex-col gap-3">
      <Box title={`Inspections · ${d.inspections.length}`}>
        {d.inspections.length ? (
          <Grid head={['No.', 'Stage', 'Status', 'Rounds', 'Raised by', 'Approved', 'Trail']}>
            {d.inspections.map((i) => <InspectionRow key={i.id} i={i} base={base} />)}
          </Grid>
        ) : none('inspections')}
      </Box>

      <Box title={`Pours · ${d.pours.length}`}>
        {d.pours.length ? (
          <Grid head={['No.', 'Pour', 'Grade', 'm³ planned / poured', 'Trucks', 'Cubes', 'Curing', 'Status']}>
            {d.pours.map((p) => (
              <tr key={p.id}>
                <td className={cx(mini, 'whitespace-nowrap')}><Link href={`${base}/pours/${p.id}`} className={link}>{p.number}</Link></td>
                <td className={mini}>{p.zone || '—'}</td>
                <td className={mini}>{p.grade}</td>
                <td className={cx(mini, 'whitespace-nowrap tabular-nums')}>{num(p.planned_m3)} / <span className="font-semibold">{num(p.actual_m3)}</span></td>
                <td className={cx(mini, 'whitespace-nowrap tabular-nums')}>{p.trucks.count}{p.trucks.rejected > 0 && <span className="block text-[11px] text-[var(--tt-danger)]">{p.trucks.rejected} sent back</span>}</td>
                <td className={mini}>
                  {p.cubes.filter((c) => c.age).length ? (
                    <ul className="space-y-0.5">
                      {p.cubes.filter((c) => c.age).map((c, k) => (
                        <li key={k} className={cx('whitespace-nowrap tabular-nums', c.passed === false && 'font-semibold text-[var(--tt-danger)]')}>
                          {c.set} · {c.age} d: {c.average ?? '—'} / {c.target ?? '—'} {c.passed === null ? '' : c.passed ? 'Pass' : 'Fail'}
                        </li>
                      ))}
                    </ul>
                  ) : <span className="text-fg-muted">{p.cubes.length ? 'Not tested yet' : '—'}</span>}
                </td>
                <td className={cx(mini, 'whitespace-nowrap')}>{p.curing.days ? `${p.curing.days} days` : '—'}{p.curing.from && <span className="block text-[11px] text-fg-muted">{shortDate(p.curing.from)} to {shortDate(p.curing.to)}</span>}</td>
                <td className={mini}><PourStatusPill status={p.status as PourStatus} /></td>
              </tr>
            ))}
          </Grid>
        ) : none('pours')}
      </Box>

      <Box title={`Quality and safety records · ${d.records.length}`}>
        {d.records.length ? (
          <Grid head={['No.', 'Kind', 'Type', 'What', 'Raised', 'Closed', 'Status']}>
            {d.records.map((r) => (
              <tr key={r.id}>
                <td className={cx(mini, 'whitespace-nowrap')}><Link href={`${base}/case/${r.id}`} className={link}>{r.number}</Link></td>
                <td className={mini}>{KIND[r.kind as QsKind]?.one || r.kind}</td>
                <td className={mini}>{r.category || '—'}{r.severity && <span className="block text-[11px] text-fg-muted">{r.severity}</span>}</td>
                <td className={mini}><span className="line-clamp-2 max-w-[22rem]">{r.text}</span></td>
                <td className={cx(mini, 'whitespace-nowrap')}>{r.issue_date ? shortDate(r.issue_date) : '—'}</td>
                <td className={cx(mini, 'whitespace-nowrap')}>{r.closed_at ? shortDate(r.closed_at) : '—'}</td>
                <td className={mini}><StatusPill status={r.status as QsStatus} /></td>
              </tr>
            ))}
          </Grid>
        ) : none('records')}
      </Box>

      <Box title={`Permits to work · ${d.permits.length}`}>
        {d.permits.length ? (
          <Grid head={['No.', 'Permit', 'Work', 'From', 'Until', 'State']}>
            {d.permits.map((p) => (
              <tr key={p.id}>
                <td className={cx(mini, 'whitespace-nowrap')}><Link href={`${base}/safety/permits/${p.id}`} className={link}>{p.number}</Link></td>
                <td className={mini}>{p.type}</td>
                <td className={mini}><span className="line-clamp-2 max-w-[18rem]">{p.work}</span></td>
                <td className={cx(mini, 'whitespace-nowrap')}>{dt(p.valid_from)}</td>
                <td className={cx(mini, 'whitespace-nowrap')}>{dt(p.valid_to)}</td>
                <td className={mini}><PermitStatePill state={p.state} /></td>
              </tr>
            ))}
          </Grid>
        ) : none('permits')}
      </Box>

      <Box title={`Documents · ${d.documents.length}`}>
        {d.documents.length ? (
          <Grid head={['Type', 'Document', 'No. / rev.', 'Result', 'Valid until', 'State']}>
            {d.documents.map((x) => (
              <tr key={x.id}>
                <td className={mini}>{x.type}{x.whole_site && <span className="block text-[11px] text-fg-muted">Whole site or company</span>}</td>
                <td className={mini}><Link href={`${base}/documents/${x.id}`} className={link}>{x.title}</Link></td>
                <td className={mini}>{[x.number, x.revision].filter(Boolean).join(' / ') || '—'}</td>
                <td className={cx(mini, x.result === 'fail' && 'font-semibold text-[var(--tt-danger)]')}>{DOC_RESULT_LABEL[x.result]}</td>
                <td className={cx(mini, 'whitespace-nowrap')}>{x.valid_to ? shortDate(x.valid_to) : 'No end'}</td>
                <td className={mini}><DocStatePill state={x.state} /></td>
              </tr>
            ))}
          </Grid>
        ) : none('documents')}
      </Box>

      {d.measurements !== null && (
        <Box title={`Measurements · ${d.measurements.length}`}>
          {d.measurements.length ? (
            <Grid head={['No.', 'Work', 'Pour', 'Quantity', 'Date', 'Contract', 'Bill', 'Status']}>
              {d.measurements.map((m) => (
                <tr key={m.id}>
                  <td className={cx(mini, 'whitespace-nowrap')}><Link href={`${base}/measurements/${m.id}`} className={link}>{m.number}</Link></td>
                  <td className={mini}><span className="line-clamp-2 max-w-[18rem]">{m.work}</span></td>
                  <td className={mini}>{m.zone || '—'}</td>
                  <td className={cx(mini, 'whitespace-nowrap tabular-nums')}>{num(m.quantity, 3)} {m.unit}</td>
                  <td className={cx(mini, 'whitespace-nowrap')}>{m.work_date ? shortDate(m.work_date) : '—'}</td>
                  <td className={mini}>{m.contract}</td>
                  <td className={mini}>{m.bill || <span className="text-fg-muted">Not billed</span>}</td>
                  <td className={mini}><MeasurementStatusPill status={m.status as MeasurementStatus} /></td>
                </tr>
              ))}
            </Grid>
          ) : none('measurements')}
        </Box>
      )}
    </div>
  );
}

/**
 * The slab record: pick a site, a tower or area and a level; everything recorded there shows in one place, and the same
 * goes out as a PDF for the client or an audit. The place is kept in the address.
 */
export function DossierPage() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const base = useQsBase();
  const siteId = Number(params.get('site')) || null;
  const locationId = params.get('loc') || null;
  const level = params.get('level') || null;
  const [busy, setBusy] = React.useState(false);

  const go = (next: { site?: number | null; loc?: string | null; level?: string | null }) => {
    const q = new URLSearchParams();
    const v = { site: siteId, loc: locationId, level, ...next };
    if (v.site) q.set('site', String(v.site));
    if (v.loc) q.set('loc', v.loc);
    if (v.level) q.set('level', v.level);
    router.replace(`${pathname}${q.toString() ? `?${q}` : ''}`, { scroll: false });
  };

  const { sites, locations, loading, error } = useSitePlaces(siteId);
  React.useEffect(() => { if (!siteId && sites.length === 1) go({ site: sites[0].id }); }, [siteId, sites.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const loc = locations.find((l) => l.id === locationId) || null;
  React.useEffect(() => { if (siteId && !locationId && locations.length === 1) go({ loc: locations[0].id }); }, [siteId, locationId, locations.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const needsLevel = Boolean(loc?.levels.length);
  const ready = Boolean(siteId && loc && (!needsLevel || (level && loc.levels.includes(level))));
  const query = ready ? { site_id: siteId!, location_id: locationId!, level: needsLevel ? level : null } : null;
  const data = useAsync(() => api.dossier(query!), [siteId, locationId, level, needsLevel], ready);

  const download = async () => {
    if (!query || !data.data) return;
    const d = data.data;
    setBusy(true);
    try {
      await api.downloadDossierPdf(query, `slab-record-${d.site.code || d.site.name}-${d.location.name}-${d.level || ''}`);
    } catch (e) { showError(messageOf(e)); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-3 pb-6">
      <PageHead title="Slab record" subtitle="Everything recorded at one place: inspections, pours, records, permits and documents"
        actions={ready && data.data ? <Btn icon={Download} loading={busy} onClick={() => void download()} className="h-10 px-4">Download PDF</Btn> : undefined}>
        <div className="space-y-4">
          {error && <p className="text-sm text-[var(--tt-danger)]">{error}</p>}
          {sites.length > 1 && (
            <Field label="Site">
              <PickOne<number> label="Site" value={siteId} many={8} placeholder="Pick the site" options={sites.map((s) => ({ value: s.id, label: s.name }))} onChange={(v) => go({ site: v, loc: null, level: null })} />
            </Field>
          )}
          {siteId && (loading && !locations.length ? <div className="h-10 animate-pulse rounded-lg bg-bg-subtle" />
            : locations.length ? (
              <Field label="Tower or area">
                <PickOne<string> label="Tower or area" value={locationId} placeholder="Pick the tower or area" options={locations.map((l) => ({ value: l.id, label: l.name }))} onChange={(v) => go({ loc: v, level: null })} />
              </Field>
            ) : <p className="text-xs text-fg-muted">This site has no towers or areas yet. Add them in BMS settings › Site setup.</p>)}
          {loc && needsLevel && (
            <Field label="Level">
              <PickOne<string> label="Level" value={level} many={40} placeholder="Pick the level" options={loc.levels.map((l) => ({ value: l, label: l }))} onChange={(v) => go({ level: v })} />
            </Field>
          )}
        </div>
      </PageHead>

      {!siteId && !loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site to start.</p>}
      {!loading && !sites.length && !error && (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/sites.svg', width: 200, height: 140, alt: '' }} title="No sites" description="You are not working at any site yet." />
        </div>
      )}
      {ready && (data.error ? <p className="text-sm text-[var(--tt-danger)]">{data.error}</p>
        : data.loading && !data.data ? <div className="h-64 animate-pulse rounded-xl bg-bg-subtle" />
          : data.data && (
            <>
              <p className="px-1 text-xs text-fg-muted"><span className="font-semibold text-fg">{data.data.site.name} · {data.data.place}</span> · made on {shortDate(data.data.generated_on)}</p>
              <div className={cx(data.loading && 'opacity-60')}><DossierView d={data.data} base={base} /></div>
            </>
          ))}
    </div>
  );
}
