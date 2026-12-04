'use client';

import React, { useEffect, useState } from 'react';
import { Check, Search, UserRoundPlus, X } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { usePermission } from '@/lib/hooks/usePermission';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { cx } from '@/theme/tokens';
import * as api from '../../api/labour.api';
import { LABOUR_ILLUSTRATIONS as ILL } from '../../constants/labour.constants';
import { useLabourAccess } from '../../hooks/useLabourAccess';
import { useLabourSites } from '../../hooks/useLabourLists';
import { usePagedList } from '../../hooks/usePagedList';
import type { HeldPunch, HeldPunchPage, HeldStatus, Labourer } from '../../types/labour.types';
import { fmtDate, fmtDateTime, fullName } from '../../utils/format';
import { DateFilter, FilterBar, FilterGrid, FilterSelect, Gate, ListShell, PageHeader, Pill, SearchBox, Tabs, primaryBtn, secondaryBtn, td, th } from '../shared/Primitives';
import { FaceAvatar } from '../shared/FaceAvatar';

interface Filters extends Record<string, unknown> { search?: string; status: HeldStatus; from: string; to: string; siteId: string; labourerId: string }
const INITIAL: Filters = { status: 'held', from: '', to: '', siteId: '', labourerId: '' };
const dangerBtn = 'inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border border-[var(--tt-danger)]/40 bg-surface px-3 text-xs font-semibold text-[var(--tt-danger)] transition-colors hover:bg-[var(--tt-danger-soft)] disabled:opacity-50 sm:text-sm';

/** What a reviewer decided for one held punch (or several at once). */
type Decision = { kind: 'release'; to?: Labourer } | { kind: 'reject' };

/**
 * Held punches (org admins for now): machine punches whose photo matched nobody, kept off attendance, pay and reports
 * until someone looks. Each one is the punch photo beside the registered face: release it (it is them, back on the
 * day), release it to the person really in the photo, or reject it (nobody's; the photo is deleted).
 */
export function HeldPunchesPage() {
  const { enabled } = useLabourAccess();
  const { isOrgAdmin } = usePermission();
  return <Gate enabled={enabled} allowed={isOrgAdmin} what="held punches"><HeldPunches /></Gate>;
}

function HeldPunches() {
  const { sites } = useLabourSites();
  const [people, setPeople] = useState<HeldPunchPage['people']>([]);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [open, setOpen] = useState<HeldPunch | null>(null);
  const [confirm, setConfirm] = useState<{ ids: number[]; decision: Decision } | null>(null);
  const [picking, setPicking] = useState<number[] | null>(null);
  const list = usePagedList<HeldPunch, Filters>(
    (f, page, pageSize) => api.listHeldPunches({
      status: f.status, from: f.from || undefined, to: f.to || undefined, siteId: f.siteId ? Number(f.siteId) : undefined,
      labourerId: f.labourerId ? Number(f.labourerId) : undefined, search: f.search || undefined, page, pageSize,
    }).then((r) => { setPeople(r.people || []); return r; }),
    INITIAL, { pageSize: 50 },
  );
  const f = list.filters;
  const held = f.status === 'held';
  useEffect(() => setSelected(new Set()), [list.rows]);

  const toggle = (id: number) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const allOnPage = held && list.rows.length > 0 && list.rows.every((r) => selected.has(r.id));
  const selectPage = () => setSelected(allOnPage ? new Set() : new Set(list.rows.map((r) => r.id)));

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <PageHeader title="Held punches" description="Machine punches whose photo matched nobody. They count nowhere (attendance, pay, reports) until you release or reject them." />

      <Tabs value={f.status} onChange={(status) => list.update({ status, labourerId: '' })}
        tabs={[{ value: 'held', label: 'On hold' }, { value: 'released', label: 'Released' }, { value: 'rejected', label: 'Rejected' }]} />

      {people.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {people.map((p) => (
            <button key={p.id} type="button" onClick={() => list.update({ labourerId: f.labourerId === String(p.id) ? '' : String(p.id) })}
              className={cx('rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors', f.labourerId === String(p.id) ? 'border-fg bg-fg text-bg' : 'border-line bg-surface text-fg-muted hover:text-fg')}>
              {p.name} <span className="opacity-70">{p.code}</span> · {p.count}
            </button>
          ))}
        </div>
      )}

      <FilterBar>
        <SearchBox value={list.searchInput} onChange={list.setSearchInput} placeholder="Search name or code…" />
        <FilterGrid>
          <DateFilter label="From" value={f.from} onChange={(from) => list.update({ from, to: f.to && f.to < from ? from : f.to })} />
          <DateFilter label="To" value={f.to} onChange={(to) => list.update({ to })} />
          <FilterSelect label="Site" value={f.siteId} onChange={(siteId) => list.update({ siteId })} anyLabel="All sites" options={sites.map((s) => ({ value: String(s.value), label: s.label }))} />
        </FilterGrid>
      </FilterBar>

      {held && selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-bg-subtle px-3 py-2">
          <span className="text-xs font-semibold text-fg">{selected.size} selected</span>
          <button type="button" className={primaryBtn} onClick={() => setConfirm({ ids: [...selected], decision: { kind: 'release' } })}><Check className="h-3.5 w-3.5" /> It is them: release</button>
          <button type="button" className={secondaryBtn} onClick={() => setPicking([...selected])}><UserRoundPlus className="h-3.5 w-3.5" /> Someone else</button>
          <button type="button" className={dangerBtn} onClick={() => setConfirm({ ids: [...selected], decision: { kind: 'reject' } })}><X className="h-3.5 w-3.5" /> Not them: reject</button>
          <button type="button" className="ml-auto text-xs font-semibold text-fg-muted hover:text-fg" onClick={() => setSelected(new Set())}>Clear</button>
        </div>
      )}

      <ListShell loading={list.initialLoading} fetching={list.fetching} error={list.error} empty={list.rows.length === 0} hasFilters={list.hasActiveFilters} onClear={list.clear}
        emptyIllustration={ILL.regularization} emptyTitle={held ? 'Nothing on hold' : `No ${f.status} punches`} emptyText={held ? 'Every punch photo matched someone.' : 'None in this range.'} minH="min-h-[260px]"
        page={list.page} totalPages={list.totalPages} total={list.total} pageSize={list.pageSize} onPage={list.setPage} onPageSize={list.setPageSize}>
        <div className="overflow-x-auto">
          <table className="w-full border-separate border-spacing-0">
            <thead>
              <tr>
                {held && <th className={cx(th, 'w-10')}><input type="checkbox" aria-label="Select this page" checked={allOnPage} onChange={selectPage} /></th>}
                <th className={th}>Punch photo · Registered</th><th className={th}>Labourer</th><th className={th}>Time</th><th className={cx(th, 'hidden lg:table-cell')}>Site</th>
                <th className={cx(th, 'hidden xl:table-cell')}>{held ? 'Why held' : 'Outcome'}</th>{held && <th className={th}><span className="sr-only">Actions</span></th>}
              </tr>
            </thead>
            <tbody>
              {list.rows.map((r) => (
                <tr key={r.id} className={cx(selected.has(r.id) && 'bg-bg-subtle/60')}>
                  {held && <td className={td}><input type="checkbox" aria-label={`Select ${r.labourer.name} ${fmtDateTime(r.punchedAt)}`} checked={selected.has(r.id)} onChange={() => toggle(r.id)} /></td>}
                  <td className={cx(td, 'w-32')}>
                    <button type="button" onClick={() => setOpen(r)} aria-label="Compare the photos" className="flex gap-1.5">
                      <Photo url={r.imageUrl} />
                      <FaceAvatar name={r.labourer.name} url={r.labourer.photoUrl} size="md" />
                    </button>
                  </td>
                  <td className={td}>
                    <div className="font-semibold text-fg">{r.labourer.name}</div>
                    <div className="text-[11px] text-fg-muted">{[r.labourer.code, r.labourer.contractorName].filter(Boolean).join(' · ')}</div>
                  </td>
                  <td className={cx(td, 'whitespace-nowrap')}>
                    <div className="text-fg">{fmtDateTime(r.punchedAt)}</div>
                    <div className="mt-0.5"><Pill tone={r.type === 'in' ? 'good' : 'neutral'}>{r.type.toUpperCase()}</Pill></div>
                  </td>
                  <td className={cx(td, 'hidden lg:table-cell')}>{r.site.name || '-'}</td>
                  <td className={cx(td, 'hidden max-w-[18rem] text-fg-muted xl:table-cell')}>
                    {held ? r.reason : <Outcome r={r} />}
                  </td>
                  {held && (
                    <td className={cx(td, 'whitespace-nowrap')}>
                      <div className="flex gap-1.5">
                        <button type="button" className={secondaryBtn} onClick={() => setConfirm({ ids: [r.id], decision: { kind: 'release' } })} title="It is them: put the punch back on their day"><Check className="h-3.5 w-3.5" /></button>
                        <button type="button" className={secondaryBtn} onClick={() => setPicking([r.id])} title="Someone else is in the photo"><UserRoundPlus className="h-3.5 w-3.5" /></button>
                        <button type="button" className={dangerBtn} onClick={() => setConfirm({ ids: [r.id], decision: { kind: 'reject' } })} title="Not them: reject"><X className="h-3.5 w-3.5" /></button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </ListShell>

      {open && (
        <Dialog open onClose={() => setOpen(null)} title={`${open.labourer.name} · ${fmtDateTime(open.punchedAt)} ${open.type.toUpperCase()}`} maxWidthClassName="max-w-3xl"
          footer={open.status === 'held' ? (
            <>
              <button type="button" className={dangerBtn} onClick={() => { setConfirm({ ids: [open.id], decision: { kind: 'reject' } }); setOpen(null); }}><X className="h-3.5 w-3.5" /> Not them: reject</button>
              <button type="button" className={secondaryBtn} onClick={() => { setPicking([open.id]); setOpen(null); }}><UserRoundPlus className="h-3.5 w-3.5" /> Someone else</button>
              <button type="button" className={primaryBtn} onClick={() => { setConfirm({ ids: [open.id], decision: { kind: 'release' } }); setOpen(null); }}><Check className="h-3.5 w-3.5" /> It is them: release</button>
            </>
          ) : undefined}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Figure label="Punch photo" url={open.imageUrl} note={open.status === 'held' ? 'Photo of this punch' : 'Photo removed after the review'} />
            <Figure label={`Registered: ${open.labourer.code}`} url={open.labourer.photoUrl} note={open.labourer.contractorName || ''} />
          </div>
          <p className="mt-3 text-xs text-fg-muted">{open.site.name ? `${open.site.name} · ` : ''}{open.status === 'held' ? open.reason : <Outcome r={open} />}</p>
        </Dialog>
      )}

      {picking && <PickPerson count={picking.length} onClose={() => setPicking(null)} onPick={(to) => { setConfirm({ ids: picking, decision: { kind: 'release', to } }); setPicking(null); }} />}

      {confirm && <ConfirmRun ids={confirm.ids} decision={confirm.decision} rows={list.rows} onClose={() => setConfirm(null)} onDone={() => { setConfirm(null); list.refetch(); }} />}
    </div>
  );
}

function Outcome({ r }: { r: HeldPunch }) {
  const when = r.resolvedAt ? fmtDate(r.resolvedAt) : '';
  if (r.status === 'released') {
    const other = r.releasedTo && r.releasedTo.id !== r.labourer.id;
    return <>Released{other ? ` to ${r.releasedTo!.name} (${r.releasedTo!.code})` : ''}{when ? ` on ${when}` : ''}{r.resolveNote ? `: ${r.resolveNote}` : ''}</>;
  }
  return <>Rejected{when ? ` on ${when}` : ''}{r.resolveNote ? `: ${r.resolveNote}` : ''}</>;
}

function Photo({ url }: { url: string | null }) {
  if (!url) return <span className="flex h-12 w-12 items-center justify-center rounded-xl border border-line bg-bg-subtle text-[10px] text-fg-muted">No photo</span>;
  // eslint-disable-next-line @next/next/no-img-element -- short-lived presigned link
  return <img src={url} alt="" className="h-12 w-12 rounded-xl border border-line bg-bg-subtle object-cover" />;
}

function Figure({ label, url, note }: { label: string; url: string | null; note: string }) {
  return (
    <figure className="flex flex-col gap-1.5">
      <figcaption className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label}</figcaption>
      <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-line bg-bg-subtle">
        {url
          // eslint-disable-next-line @next/next/no-img-element -- short-lived presigned link (refresh the list if it has expired)
          ? <img src={url} alt={label} className="h-full w-full object-contain" />
          : <span className="text-xs text-fg-muted">No photo</span>}
      </div>
      {note && <p className="text-[11px] text-fg-muted">{note}</p>}
    </figure>
  );
}

/** Search any labourer: the person really in the photo. Their record at the punch's site gets the punch. */
function PickPerson({ count, onClose, onPick }: { count: number; onClose: () => void; onPick: (l: Labourer) => void }) {
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Labourer[]>([]);
  useEffect(() => {
    const t = setTimeout(() => api.listLabourers({ search: q.trim() || undefined, pageSize: 10 }).then((r) => setItems(r.items || [])).catch(() => setItems([])), 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Dialog open onClose={onClose} title={`Who is in the photo${count > 1 ? ` (${count} punches)` : ''}?`} maxWidthClassName="max-w-md">
      <div className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2">
        <Search className="h-3.5 w-3.5 text-fg-subtle" aria-hidden />
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or code…" aria-label="Search labourers" className="w-full border-none bg-transparent text-sm outline-none focus:ring-0" />
      </div>
      <ul className="mt-2 max-h-80 overflow-auto">
        {items.map((l) => (
          <li key={l.id}>
            <button type="button" onClick={() => onPick(l)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left hover:bg-bg-subtle">
              <FaceAvatar name={fullName(l)} url={l.photoUrl} size="md" />
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-fg">{fullName(l)}</span>
                <span className="block truncate text-[11px] text-fg-muted">{[l.code, l.siteName, l.contractorName].filter(Boolean).join(' · ')}</span>
              </span>
            </button>
          </li>
        ))}
        {items.length === 0 && <li className="px-2 py-6 text-center text-xs text-fg-muted">No labourer found</li>}
      </ul>
      <p className="mt-2 text-[11px] text-fg-muted">They need a record at the site of the punch.</p>
    </Dialog>
  );
}

/** Confirms, then releases or rejects each punch one after the other; failures stay on hold and are listed. */
function ConfirmRun({ ids, decision, rows, onClose, onDone }: { ids: number[]; decision: Decision; rows: HeldPunch[]; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState<Array<{ id: number; message: string }>>([]);
  const reject = decision.kind === 'reject';
  const to = decision.kind === 'release' ? decision.to : undefined;
  const n = ids.length;
  const who = (id: number) => { const r = rows.find((x) => x.id === id); return r ? `${r.labourer.name} ${fmtDateTime(r.punchedAt)}` : `#${id}`; };

  const run = async () => {
    setRunning(true);
    const bad: Array<{ id: number; message: string }> = [];
    let ok = 0;
    for (const id of ids) {
      try {
        if (reject) await api.rejectHeldPunch(id, { note: note.trim() || undefined });
        else await api.releaseHeldPunch(id, { labourerId: to?.id, note: note.trim() || undefined });
        ok += 1;
      } catch (e) {
        bad.push({ id, message: messageOf(e) });
      }
      setDone(ok + bad.length);
    }
    setRunning(false);
    if (ok) showSuccess(`${reject ? 'Rejected' : 'Released'} ${ok} ${ok === 1 ? 'punch' : 'punches'}`);
    if (bad.length) { setFailed(bad); showError(`${bad.length} could not be ${reject ? 'rejected' : 'released'}`); } else onDone();
  };

  const title = reject ? `Reject ${n} ${n === 1 ? 'punch' : 'punches'}?` : to ? `Release ${n} to ${fullName(to)}?` : `Release ${n} ${n === 1 ? 'punch' : 'punches'}?`;
  return (
    <Dialog open onClose={running ? () => {} : failed.length ? onDone : onClose} title={title} maxWidthClassName="max-w-md"
      footer={failed.length ? <button type="button" className={secondaryBtn} onClick={onDone}>Close</button> : (
        <>
          <button type="button" className={secondaryBtn} disabled={running} onClick={onClose}>Cancel</button>
          <button type="button" className={reject ? dangerBtn : primaryBtn} disabled={running} onClick={run}>
            {running ? `${done} of ${n}…` : reject ? 'Reject' : 'Release'}
          </button>
        </>
      )}>
      <p className="text-sm text-fg">
        {reject
          ? 'Not them and nobody to give it to. The punch is dropped for good and its photo deleted.'
          : to ? `The punch goes on ${fullName(to)} (${to.code})'s day at the site of the punch, paired with their other punches.`
            : 'It is them. The punch goes back on their day and is paired with their other punches.'}
      </p>
      {!failed.length && (
        <label className="mt-3 block text-xs font-semibold text-fg-muted">
          Note (optional)
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={255} disabled={running} className="mt-1 h-9 w-full rounded-lg border border-line bg-surface px-2.5 text-sm text-fg" placeholder={reject ? 'e.g. stranger, not on our rolls' : 'e.g. dark photo, checked with site'} />
        </label>
      )}
      {failed.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs">
          {failed.map((x) => <li key={x.id} className="text-[var(--tt-danger)]">{who(x.id)}: {x.message}</li>)}
        </ul>
      )}
    </Dialog>
  );
}
