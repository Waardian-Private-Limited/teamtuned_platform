'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowLeft, Check, CornerUpLeft, Download, FilePlus2, PenLine, Send } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { formatDate, formatDateTime } from '@/lib/datetime';
import { showSuccess } from '@/lib/toast';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, btnClass } from '@/features/performance/components/ui';
import { LevelStepper } from '@/features/quality-safety/components/CasePage';
import { areaCls, Field, PhotoGrid, PhotoPicker } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import type { QsPhoto } from '@/features/quality-safety/types/qs.types';
import { num, toPhotos } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/dpr.api';
import type { DprData, DprReport, DprSection, SectionRule } from '../../api/dpr.api';
import { SECTION_LABEL, SKY_LABEL, VISITOR_LABEL } from '../../constants/dpr.constants';
import { ApprovalNotes } from '../billing/MeasurementPage';
import { decisionWords, ReasonDialog, useStep } from '../billing/parts';
import { Box, Fact, StepDrawer } from '../pours/parts';
import { dropErrors, otherErrors } from '../ui';
import { uploadFile } from '../safety/parts';
import { LegacyView } from './LegacyView';
import { AutoBlock, DprStatusPill, LinesTable, MiniTable, TargetsTable } from './parts';

/** A red line under a section's title (what sending needs). */
const SectionError = ({ text }: { text?: string }) => (text ? <p role="alert" className="-mt-1 mb-2 text-xs font-medium text-[var(--tt-danger)]">{text}</p> : null);

/**
 * The typed sections of a report, read only. With `sections` (the report): the sections that are on, required ones marked
 * with *; without (an addendum's corrected sections): only the sections the data holds. Plus any with an error from sending.
 */
export function SectionsView({ data, sections, errors = {} }: { data: Partial<DprData>; sections?: Record<DprSection, SectionRule>; errors?: Record<string, string> }) {
  const show = (k: DprSection) => (sections ? Boolean(sections[k]?.on) : k in data) || Boolean(errors[k]);
  const title = (k: DprSection) => (sections?.[k]?.required ? <>{SECTION_LABEL[k]}<span className="text-[var(--tt-danger)]"> *</span></> : SECTION_LABEL[k]);
  return (
    <>
      {show('work_done') && (
        <Box title={title('work_done')}><SectionError text={errors.work_done} /><LinesTable lines={data.work_done || []} /></Box>
      )}
      {show('planned') && (
        <Box title={title('planned')}><SectionError text={errors.planned} /><LinesTable lines={data.planned || []} /></Box>
      )}
      {show('machinery') && (
        <Box title={title('machinery')}>
          <SectionError text={errors.machinery} />
          {(data.machinery || []).length ? (
            <MiniTable head={['Machine', 'Count', 'Hours', 'Idle']} rows={(data.machinery || []).map((m) => [m.name, m.count, m.hours === null ? '—' : num(m.hours, 2), m.idle ? 'Idle' : ''])} />
          ) : <p className="text-xs text-fg-muted">None</p>}
        </Box>
      )}
      {show('weather') && (
        <Box title={title('weather')}>
          <SectionError text={errors.weather} />
          <p className="text-sm text-fg">{data.weather?.sky ? <><span className="font-semibold">{SKY_LABEL[data.weather.sky]}</span>{data.weather.sky === 'rain' && <span className="text-fg-muted"> · {num(data.weather.rain_hours ?? 0, 1)} h of rain</span>}</> : <span className="text-fg-muted">Not given</span>}</p>
        </Box>
      )}
      {show('hindrances') && (
        <Box title={title('hindrances')}>
          <SectionError text={errors.hindrances} />
          {(data.hindrances || []).length ? (
            <MiniTable head={['Reason', 'Who', 'Hours', 'Place', 'Note']} rows={(data.hindrances || []).map((h) => [
              h.reason, h.party || '—', h.hours === null ? '—' : num(h.hours, 1), h.place || '—', h.note || '',
            ])} />
          ) : <p className="text-xs text-fg-muted">None</p>}
        </Box>
      )}
      {show('visitors') && (
        <Box title={title('visitors')}>
          <SectionError text={errors.visitors} />
          {(data.visitors || []).length ? (
            <MiniTable head={['Who', 'Name', 'Note']} rows={(data.visitors || []).map((v) => [VISITOR_LABEL[v.who] || v.who, v.name || '—', v.note || ''])} />
          ) : <p className="text-xs text-fg-muted">None</p>}
        </Box>
      )}
      {show('remarks') && (
        <Box title={title('remarks')}>
          <SectionError text={errors.remarks} />
          {data.remarks ? <p className="whitespace-pre-wrap text-sm text-fg">{data.remarks}</p> : <p className="text-xs text-fg-muted">None</p>}
        </Box>
      )}
    </>
  );
}

/** A correction: what is corrected, and photos. The report itself does not change. */
function AddendumDrawer({ open, r, onClose, onDone }: { open: boolean; r: DprReport; onClose: () => void; onDone: (d: DprReport) => void }) {
  const s = useStep<DprReport>(onDone, 'Correction added');
  const [note, setNote] = React.useState('');
  const [photos, setPhotos] = React.useState<QsPhoto[]>([]);
  const { reset, setErrors } = s;
  React.useEffect(() => { if (open) { setNote(''); setPhotos([]); reset(); } }, [open, reset]);
  const e = s.errors;
  return (
    <StepDrawer open={open} title={`Add correction · ${r.number}`} onClose={onClose} busy={s.busy} cta="Add correction" general={s.general || otherErrors(e, (k) => k === 'note' || k === 'photos')}
      onSubmit={() => void s.run(note.trim() ? {} : { note: 'Say what is corrected' }, () => api.addAddendum(r.id, { note: note.trim(), photos: toPhotos(photos) }))}>
      <p className="text-xs text-fg-muted">{r.site.name} · {formatDate(r.report_date, 'long')}. The report stays as it was sent; the correction is shown with it.</p>
      <Field label="What is corrected" required error={e.note}>
        <textarea autoFocus rows={4} maxLength={2000} value={note} aria-label="What is corrected" placeholder="Slab 3 shuttering was 140 m², not 120 m²"
          onChange={(x) => { setNote(x.target.value); setErrors((v) => dropErrors(v, 'note')); }} className={areaCls(e.note)} />
      </Field>
      <Field label="Photos" error={e.photos}>
        <PhotoPicker value={photos} max={10} upload={uploadFile} error={e.photos} ariaLabel="Add correction photo" onChange={setPhotos} />
      </Field>
    </StepDrawer>
  );
}

type Act = 'approve' | 'send_back';

/** One day's report: every section, the day's records, targets, photos, corrections, the approval and what the person may do. */
export function ReportPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: r, loading, error, setData } = useAsync(() => api.report(id), [id]);
  const [act, setAct] = React.useState<Act | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [sending, setSending] = React.useState(false);
  const [pdfBusy, setPdfBusy] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');

  if (loading && !r) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !r) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Report not available" description={error || 'It is not one you can see.'} />
      </div>
    );
  }

  const can = r.can;
  const legacy = r.source === 'legacy';
  const hasApproval = Boolean(r.approval && r.approval.steps.length);
  const back = `${base}/dpr?site=${r.site_id}&month=${r.report_date.slice(0, 7)}`;

  async function send() {
    setGeneral(''); setErrors({}); setSending(true);
    try {
      const out = await api.submit(r!.id);
      setData(out);
      showSuccess('Sent for approval');
    } catch (e) { const f = fieldErrorsOf(e); setErrors(f.fields); setGeneral(f.general); } finally { setSending(false); }
  }
  async function pdf() {
    setGeneral(''); setPdfBusy(true);
    try { await api.downloadPdf(r!.id, r!.number); } catch (e) { setGeneral(messageOf(e)); } finally { setPdfBusy(false); }
  }
  const sectionKeys = ['work_done', 'planned', 'machinery', 'weather', 'hindrances', 'visitors', 'remarks', 'photos'];
  const rest = general || otherErrors(errors, (k) => sectionKeys.includes(k));

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex flex-col gap-3 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex min-w-0 items-start gap-2">
            <Link href={back} aria-label="Back to the calendar" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{r.number}</h1>
                <DprStatusPill status={r.status} />
              </div>
              <p className="text-sm font-semibold text-fg">{formatDate(r.report_date, 'long')}</p>
              <p className="text-xs text-fg-muted sm:text-[13px]">{r.site.name}{r.sent_back_count > 0 && ` · sent back ${r.sent_back_count} time${r.sent_back_count === 1 ? '' : 's'}`}</p>
              {legacy && <p className="text-xs font-semibold text-fg">Copied from the old DPR (read only)</p>}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:justify-end">
            {can.approve && <Btn icon={Check} onClick={() => setAct('approve')} className="h-10 px-4">Approve</Btn>}
            {can.send_back && <Btn variant="secondary" icon={CornerUpLeft} onClick={() => setAct('send_back')} className="h-10">Send back</Btn>}
            {can.edit && <Link href={`${base}/dpr/fill?site=${r.site_id}&date=${r.report_date}`} className={cx(btnClass('secondary'), 'h-10')}><PenLine className="h-3.5 w-3.5" />Edit</Link>}
            {can.submit && <Btn icon={Send} loading={sending} onClick={() => void send()} className="h-10 px-4">Send</Btn>}
            {can.addendum && <Btn variant="secondary" icon={FilePlus2} onClick={() => setAdding(true)} className="h-10">Add correction</Btn>}
            <Btn variant="secondary" icon={Download} loading={pdfBusy} onClick={() => void pdf()} className="h-10">PDF</Btn>
          </div>
        </div>
        {rest && <p role="alert" className="text-xs font-medium text-[var(--tt-danger)]">{rest}</p>}
        {hasApproval && <div className="border-t border-line pt-3"><LevelStepper approval={r.approval!} /></div>}
        {r.status === 'draft' && r.sent_back_count > 0 && <p className="border-t border-line pt-3 text-xs font-medium text-fg">Sent back. Fix it and send it again.</p>}
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          {legacy ? (
            <>
              <Box title="Old DPR"><LegacyView value={r.data.legacy || {}} /></Box>
              {r.data.remarks && <Box title={SECTION_LABEL.remarks}><p className="whitespace-pre-wrap text-sm text-fg">{r.data.remarks}</p></Box>}
              <Box title="Concrete"><AutoBlock auto={r.auto} /></Box>
            </>
          ) : (
            <>
              <SectionsView data={r.data} sections={r.sections} errors={errors} />
              <Box title="From the day's records" right={r.auto_live ? <span className="text-[11px] text-fg-muted">Live until sent</span> : <span className="text-[11px] text-fg-muted">As at sending</span>}>
                <AutoBlock auto={r.auto} />
              </Box>
              <Box title="Month targets"><TargetsTable targets={r.targets} /></Box>
            </>
          )}

          <Box title={<>{r.photos.length ? `Photos · ${r.photos.length}` : 'Photos'}{!legacy && r.min_photos > 0 && <span className="normal-case tracking-normal"> · at least {r.min_photos}<span className="text-[var(--tt-danger)]"> *</span></span>}</>}>
            <SectionError text={errors.photos} />
            <PhotoGrid photos={r.photos} />
          </Box>

          {(r.addenda.length > 0 || can.addendum) && (
            <Box title={r.addenda.length ? `Corrections · ${r.addenda.length}` : 'Corrections'}
              right={can.addendum ? <Btn size="sm" variant="secondary" icon={FilePlus2} onClick={() => setAdding(true)}>Add correction</Btn> : undefined}>
              {!r.addenda.length ? <p className="text-xs text-fg-muted">No corrections.</p> : (
                <ol className="space-y-3">
                  {r.addenda.map((a) => (
                    <li key={a.id} className="space-y-2 rounded-lg border border-line p-3">
                      <p className="text-[11px] text-fg-muted"><span className="font-semibold text-fg">{a.created_by?.name || 'Someone'}</span> · {formatDateTime(a.created_at)}</p>
                      <p className="whitespace-pre-wrap text-sm text-fg">{a.note}</p>
                      {a.data && Object.keys(a.data).length > 0 && <div className="space-y-2"><SectionsView data={a.data} /></div>}
                      {a.photos.length > 0 && <PhotoGrid photos={a.photos} size="sm" />}
                    </li>
                  ))}
                </ol>
              )}
            </Box>
          )}
        </div>

        <div className="min-w-0 space-y-3">
          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
              <Fact label="Started by">{r.created_by?.name || '—'}</Fact>
              <Fact label="Sent by">{r.submitted_by?.name || '—'}</Fact>
              <Fact label="Sent on">{r.submitted_at ? formatDateTime(r.submitted_at) : '—'}</Fact>
              <Fact label="Approved on">{r.approved_at ? formatDateTime(r.approved_at) : '—'}</Fact>
            </dl>
          </Box>
          <Box title="Approval">
            {r.approval && hasApproval ? <ApprovalNotes approval={r.approval} />
              : <p className="text-xs text-fg-muted">{r.status === 'draft' ? 'Not sent yet.' : r.status === 'archived' ? 'Old report, no approval here.' : r.status === 'approved' ? 'Approved.' : 'Waiting.'}</p>}
          </Box>
        </div>
      </div>

      {act && (
        <ReasonDialog<DprReport> words={act === 'approve' ? { ...decisionWords('approve', 'report'), body: 'The report is locked once approved. Later changes are corrections.' } : { ...decisionWords('send_back', 'report'), body: 'It becomes a draft again, to be fixed and sent again.' }}
          field={act === 'approve' ? 'note' : 'reason'} call={(text) => (act === 'approve' ? api.approve(r.id, text) : api.sendBack(r.id, text))}
          onClose={() => setAct(null)} onDone={(d) => { setAct(null); setData(d); }} />
      )}
      {can.addendum && <AddendumDrawer open={adding} r={r} onClose={() => setAdding(false)} onDone={(d) => { setAdding(false); setData(d); }} />}
    </div>
  );
}
