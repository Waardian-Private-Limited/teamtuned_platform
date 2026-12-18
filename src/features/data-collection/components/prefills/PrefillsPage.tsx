'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowLeft, Lock, Search, UserPlus } from 'lucide-react';
import { Dialog } from '@/components/ui/Dialog';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { usePermission } from '@/lib/hooks/usePermission';
import * as api from '../../api/dc.api';
import { DC_PERMISSIONS } from '../../constants/dc.constants';
import { useAsync } from '../../hooks/useAsync';
import type { PersonOption } from '../../types/dc.types';
import { Btn, Card, PageHeader, Skeleton, inputCls } from '../shared/Ui';
import { PrefillDrawer, lastChange } from './PrefillDrawer';

type Show = 'all' | 'unset';

/**
 * A form's Prefills page: the "keep from last time" values of every place the form offers (or of every person, for a
 * form without a place field). A report updates its place's row; admins set or change a row here.
 */
export function PrefillsPage({ formId, basePath }: { formId: number; basePath: string }) {
  const router = useRouter();
  const { areaAny } = usePermission();
  // Changing needs forms or assignments (the server checks again); reports only view.
  const canEdit = areaAny([DC_PERMISSIONS.FORMS, DC_PERMISSIONS.ASSIGN]);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  useEffect(() => { const t = setTimeout(() => setQuery(search.trim()), 300); return () => clearTimeout(t); }, [search]);
  const { data, loading, error, refetch } = useAsync(() => api.listPrefills(formId, query || undefined), [formId, query]);
  const [show, setShow] = useState<Show>('all');
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const back = () => router.push(`${basePath}/${formId}`);

  const perPerson = data?.per === 'employee';
  const items = (data?.items || []).filter((r) => show === 'all' || r.filled === 0);
  const unset = (data?.items || []).filter((r) => r.filled === 0).length;
  const who = perPerson ? 'Person' : data?.sources.length === 1 && data.sources[0] === 'other' ? 'Location' : data?.sources.length === 1 ? 'Site' : 'Site / location';

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6">
      <div className="mb-2"><Btn variant="ghost" icon={<ArrowLeft className="h-4 w-4" />} onClick={back}>Back to form</Btn></div>
      <PageHeader title={data ? `Prefills · ${data.form.name}` : 'Prefills'}
        subtitle={perPerson ? 'What each person’s next entry starts with. Each report updates its row.' : 'What the next report at each place starts with. Each report updates its row.'}
        actions={perPerson && canEdit && <Btn variant="primary" icon={<UserPlus className="h-4 w-4" />} onClick={() => setAdding(true)}>Add person</Btn>} />

      {error && !data ? (
        <Card className="text-center">
          <p className="text-sm text-[var(--tt-danger)]">{error}</p>
          <Btn className="mt-3" onClick={back}>Back to form</Btn>
        </Card>
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-3">
            <div className="relative min-w-0 flex-1 basis-56 sm:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-fg-subtle" />
              <input aria-label="Search" className={`${inputCls()} pl-9`} placeholder={perPerson ? 'Search people' : 'Search by name or code'} value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <SegmentedControl<Show> value={show} onChange={setShow} options={[{ value: 'all', label: 'All' }, { value: 'unset', label: `Not set yet${data ? ` (${unset})` : ''}` }]} />
          </div>
          {loading && !data ? (
            <Card><div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9" />)}</div></Card>
          ) : !items.length ? (
            <Card className="py-10 text-center">
              <h3 className="text-sm font-bold text-fg">{query || show === 'unset' ? 'Nothing matches' : perPerson ? 'No one has kept values yet' : 'No places to show'}</h3>
              <p className="mt-1 text-xs text-fg-muted">{perPerson ? 'Rows appear after a person’s first report, or add a person to set values now.' : 'Places come from the sites and other locations the form offers.'}</p>
            </Card>
          ) : (
            <Card className="!p-0 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-line bg-bg-subtle text-xs text-fg-muted">
                    <tr>
                      <th className="sticky left-0 z-[1] bg-bg-subtle px-4 py-2.5 font-semibold">{who}</th>
                      {data!.columns.map((c) => (
                        <th key={c.key} className="whitespace-nowrap px-3 py-2.5 font-semibold">
                          <span className="inline-flex items-center gap-1">{c.label}{c.locked && <Lock className="h-3 w-3" aria-label="People cannot change it" />}</span>
                        </th>
                      ))}
                      <th className="whitespace-nowrap px-3 py-2.5 font-semibold">Last change</th>
                      <th className="px-3 py-2.5 text-right font-semibold"><span className="sr-only">Actions</span></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {items.map((r) => {
                      const change = lastChange(r);
                      return (
                        <tr key={r.scope} className="group hover:bg-bg-subtle">
                          <td className="sticky left-0 z-[1] bg-surface px-4 py-2.5 group-hover:bg-bg-subtle">
                            <span className="block max-w-[14rem] truncate font-semibold text-fg">{r.name}</span>
                            {(r.code || (!perPerson && data!.sources.length > 1)) && <span className="block text-[11px] text-fg-muted">{[r.code, !perPerson && data!.sources.length > 1 ? (r.scope_type === 'site' ? 'Site' : 'Other location') : null].filter(Boolean).join(' · ')}</span>}
                          </td>
                          {data!.columns.map((c) => <td key={c.key} className="max-w-[16rem] truncate px-3 py-2.5 text-fg" title={r.texts[c.key] || ''}>{r.texts[c.key] || <span className="text-fg-subtle">—</span>}</td>)}
                          <td className="whitespace-nowrap px-3 py-2.5 text-xs text-fg-muted">{change || 'Not set yet'}</td>
                          <td className="px-3 py-2.5 text-right"><Btn onClick={() => setOpen(r.scope)}>{canEdit ? 'View / Edit' : 'View'}</Btn></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {data && <p className="mt-3 text-xs text-fg-muted">{data.items.length} {perPerson ? (data.items.length === 1 ? 'person' : 'people') : data.items.length === 1 ? 'place' : 'places'} · {unset} not set yet{loading ? ' · loading…' : ''}</p>}
        </>
      )}

      <PrefillDrawer formId={formId} scope={open} canEdit={canEdit} onClose={() => setOpen(null)} onSaved={() => void refetch()} />
      <AddPerson open={adding} onClose={() => setAdding(false)} onPick={(p) => { setAdding(false); setOpen(`employee:${p.id}`); }} />
    </div>
  );
}

/** Pick a person to set kept values for (the form has no place field, so values are kept per person). */
function AddPerson({ open, onClose, onPick }: { open: boolean; onClose: () => void; onPick: (p: PersonOption) => void }) {
  const [q, setQ] = useState('');
  const [found, setFound] = useState<PersonOption[]>([]);
  const [problem, setProblem] = useState('');
  useEffect(() => {
    if (!open) return undefined;
    const t = setTimeout(() => {
      api.searchPeople(q).then((r) => { setFound(r.items); setProblem(''); }).catch(() => { setFound([]); setProblem('Could not load people'); });
    }, 250);
    return () => clearTimeout(t);
  }, [q, open]);
  useEffect(() => { if (!open) setQ(''); }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title="Add person" footer={<Btn onClick={onClose}>Cancel</Btn>}>
      <input autoFocus aria-label="Search people" className={inputCls(Boolean(problem))} placeholder="Search by name or code" value={q} onChange={(e) => setQ(e.target.value)} />
      {problem && <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--tt-danger)]">{problem}</p>}
      <ul className="mt-2 max-h-72 space-y-0.5 overflow-y-auto rounded-lg border border-line p-1">
        {found.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between rounded-md px-2.5 py-2 text-left text-sm text-fg hover:bg-bg-subtle">
              <span>{p.name} <span className="text-[11px] text-fg-subtle">{p.employee_code}</span></span>
            </button>
          </li>
        ))}
        {!found.length && <li className="px-2.5 py-3 text-xs text-fg-muted">No one found</li>}
      </ul>
    </Dialog>
  );
}
