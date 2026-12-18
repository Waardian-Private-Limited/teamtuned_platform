'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Lock, Save } from 'lucide-react';
import { Drawer } from '@/components/ui/Drawer';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { ApiError, messageOf } from '@/lib/api/errors';
import { showError, showInfo, showSuccess } from '@/lib/toast';
import * as api from '../../api/dc.api';
import { useAsync } from '../../hooks/useAsync';
import type { Errors, PrefillHistoryItem, PrefillMeta, Values } from '../../types/dc.types';
import { Btn, Labeled, Pill, Skeleton, inputCls } from '../shared/Ui';
import { FormRenderer } from '../renderer/FormRenderer';
import { SubmissionDrawer } from '../submissions/SubmissionsPage';

type Tab = 'values' | 'history';

/** "16 Dec", with the year when it is not this year. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso}T00:00:00` : iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString([], { day: 'numeric', month: 'short', ...(d.getFullYear() !== new Date().getFullYear() ? { year: 'numeric' } : {}) });
}

/** "Nauman Pathan · 16 Dec · Report", or null when nothing is kept yet. */
export function lastChange(m: PrefillMeta): string | null {
  if (!m.source && !m.updated_at) return null;
  return [m.updated_by || (m.source === 'admin' ? 'An admin' : null), shortDate(m.updated_at), m.source === 'submission' ? 'Report' : 'Admin'].filter(Boolean).join(' · ');
}

const sameValues = (a: Values, b: Values) => JSON.stringify(a) === JSON.stringify(b);

/** One place's (or person's) kept values: view / edit them, and every change in the history. */
export function PrefillDrawer({ formId, scope, canEdit, onClose, onSaved }: { formId: number; scope: string | null; canEdit: boolean; onClose: () => void; onSaved: () => void }) {
  const [tab, setTab] = useState<Tab>('values');
  const { data: loaded, loading, error, setData } = useAsync(() => api.getPrefill(formId, scope as string), [formId, scope], scope !== null);
  // Only the record of the scope now open (the last one stays in memory while the next loads).
  const data = loaded && loaded.scope === scope ? loaded : null;
  const [values, setValues] = useState<Values>({});
  const [errors, setErrors] = useState<Errors>({});
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [forbidden, setForbidden] = useState(false);
  const [confirm, setConfirm] = useState<ConfirmState | null>(null);
  const [page, setPage] = useState(1);
  const [historyKey, setHistoryKey] = useState(0);
  const [report, setReport] = useState<number | null>(null);

  useEffect(() => { setTab('values'); setErrors({}); setNote(''); setPage(1); setForbidden(false); }, [scope]);
  useEffect(() => { if (data) setValues(data.values || {}); }, [data]);

  const history = useAsync(() => api.prefillHistory(formId, scope as string, page), [formId, scope, page, historyKey], scope !== null && tab === 'history');
  const editable = canEdit && !forbidden;
  const dirty = Boolean(data) && !sameValues(values, data?.values || {});
  const lockedLabels = useMemo(() => (data ? data.schema.fields.filter((f) => data.locks.includes(f.key)).map((f) => f.label) : []), [data]);

  const close = () => (editable && dirty
    ? setConfirm({ title: 'Leave without saving?', cta: 'Leave', danger: true, body: 'Your changes to these values will be lost.', run: onClose })
    : onClose());

  const save = async () => {
    if (!scope) return;
    setBusy(true); setErrors({});
    try {
      const out = await api.savePrefill(formId, scope, { values, note: note.trim() || undefined });
      setData(out);
      setNote('');
      if (out.changed === 0) showInfo('Nothing changed');
      else { showSuccess('Saved'); onSaved(); setHistoryKey((k) => k + 1); }
    } catch (e) {
      const server = e instanceof ApiError ? (e.data as { details?: { errors?: Errors } })?.details?.errors : undefined;
      if (e instanceof ApiError && e.status === 403) { setForbidden(true); showError('You can view these values but not change them'); } else if (server && Object.keys(server).length) { setErrors(server); showError('Fix the highlighted fields'); } else showError(messageOf(e));
    } finally { setBusy(false); }
  };

  const meta = data ? lastChange(data) : null;
  const title = data ? `${data.name}${data.code ? ` · ${data.code}` : ''}` : 'Kept values';
  const pages = history.data ? Math.max(1, Math.ceil(history.data.total / history.data.page_size)) : 1;

  return (
    <>
      <Drawer open={scope !== null} onClose={close} title={title} maxWidthClassName="sm:max-w-xl"
        footer={tab === 'values' && data ? (
          <div className="flex justify-end gap-2">
            <Btn onClick={close}>{editable ? 'Cancel' : 'Close'}</Btn>
            {editable && <Btn variant="primary" busy={busy} icon={<Save className="h-4 w-4" />} onClick={save}>Save</Btn>}
          </div>
        ) : undefined}>
        <div className="space-y-4 p-4 sm:p-6">
          <SegmentedControl<Tab> value={tab} onChange={setTab} options={[{ value: 'values', label: 'Values' }, { value: 'history', label: 'History' }]} />
          {tab === 'values' && (
            <>
              {loading && !data && <Skeleton className="h-64" />}
              {error && <p className="text-sm text-[var(--tt-danger)]">{error}</p>}
              {data && (
                <>
                  <div className="space-y-1 text-xs text-fg-muted">
                    <p>{meta ? <>Last change: <span className="font-semibold text-fg">{meta}</span></> : 'Not set yet. The first report here keeps its values, or set them now.'}</p>
                    {data.source === 'submission' && data.submission_id && <button type="button" onClick={() => setReport(data.submission_id as number)} className="font-semibold text-fg underline">Open the report</button>}
                    {lockedLabels.length > 0 && <p className="inline-flex items-start gap-1"><Lock className="mt-0.5 h-3 w-3 shrink-0" /><span>People cannot change: {lockedLabels.join(', ')}</span></p>}
                    {!editable && <p>You can view these values but not change them.</p>}
                  </div>
                  <FormRenderer schema={data.schema} values={values} onChange={(v) => { setValues(v); if (Object.keys(errors).length) setErrors({}); }} errors={errors} env={{ readOnly: !editable }} />
                  {editable && (
                    <Labeled label="Why the change (optional)">
                      <input className={inputCls()} value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder="e.g. PO amended" />
                    </Labeled>
                  )}
                </>
              )}
            </>
          )}
          {tab === 'history' && (
            <>
              {history.loading && !history.data && <Skeleton className="h-40" />}
              {history.error && <p className="text-sm text-[var(--tt-danger)]">{history.error}</p>}
              {history.data && history.data.items.length === 0 && <p className="text-sm text-fg-muted">No changes yet.</p>}
              <ul className="space-y-2">
                {history.data?.items.map((h) => <HistoryEntry key={h.id} h={h} onReport={setReport} />)}
              </ul>
              {history.data && pages > 1 && (
                <div className="flex items-center justify-between gap-2 text-xs text-fg-muted">
                  <Btn disabled={page <= 1 || history.loading} onClick={() => setPage(page - 1)}>Newer</Btn>
                  <span>Page {page} of {pages}</span>
                  <Btn disabled={page >= pages || history.loading} onClick={() => setPage(page + 1)}>Older</Btn>
                </div>
              )}
            </>
          )}
        </div>
      </Drawer>
      <SubmissionDrawer id={report} onClose={() => setReport(null)} />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </>
  );
}

function HistoryEntry({ h, onReport }: { h: PrefillHistoryItem; onReport: (id: number) => void }) {
  const when = new Date(h.created_at);
  return (
    <li className="rounded-lg border border-line p-3">
      <div className="flex flex-wrap items-center gap-2">
        <Pill label={h.source === 'submission' ? 'Report' : 'Admin'} tone={h.source === 'admin' ? 'strong' : 'neutral'} />
        <span className="text-xs font-semibold text-fg">{h.actor?.name || 'Someone'}</span>
        <span className="text-[11px] text-fg-muted">{Number.isNaN(when.getTime()) ? h.created_at : when.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })}</span>
      </div>
      {h.source === 'submission' && h.submission_id && (
        <button type="button" onClick={() => onReport(h.submission_id as number)} className="mt-1 text-xs font-semibold text-fg underline">
          Report{h.work_date ? ` of ${shortDate(h.work_date)}` : ''}
        </button>
      )}
      {h.source === 'admin' && h.note && <p className="mt-1 text-xs text-fg">“{h.note}”</p>}
      <ul className="mt-2 space-y-1">
        {h.changes.map((c) => (
          <li key={c.key} className="flex flex-wrap items-center gap-1 text-xs">
            <span className="font-semibold text-fg">{c.label}:</span>
            <span className="text-fg-muted">{c.before_text || '—'}</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-fg-subtle" aria-label="to" />
            <span className="text-fg">{c.after_text || '—'}</span>
          </li>
        ))}
      </ul>
    </li>
  );
}
