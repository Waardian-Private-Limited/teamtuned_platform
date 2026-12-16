'use client';

import React from 'react';
import { ChevronLeft, ChevronRight, Split } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { fieldErrorsOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, IconBtn, PageHead } from '@/features/performance/components/ui';
import { Field } from '@/features/quality-safety/components/parts';
import * as api from '../../api/commercial.api';
import type { EstimateCell, Estimates } from '../../api/commercial.api';
import { qtyText } from '../../constants/commercial.constants';
import { PickOne } from '../ui';
import { SitePicker, useUrlState } from './parts';
import { SpreadDrawer } from './SpreadDrawer';

const keyOf = (item: number, loc: string, level: string | null, zone: string | null) => `${item}|${loc}|${level ?? ''}|${zone ?? ''}`;
const parse = (s: string) => (s.trim() === '' ? null : Number(s));
const valid = (s: string) => s.trim() === '' || (Number.isFinite(Number(s)) && Number(s) >= 0);

/** A column of the grid: the whole tower, a level, or one pour of a level. */
interface Col { key: string; level: string | null; zone: string | null; label: string; sub?: string; hasPours?: boolean }

/**
 * Planned quantity of each BOQ item at each place. Pick a tower: rows are items, columns its levels (top floor first);
 * a level with pours opens into one column per pour. Type quantities, changed cells are marked, Save sends them all at
 * once. "Spread" fills an item from one total.
 */
export function EstimatesPage() {
  const [url, setUrl] = useUrlState(['site', 'tower']);
  const siteId = Number(url.site) || null;
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [open, setOpen] = React.useState<string[]>([]);
  const [busy, setBusy] = React.useState(false);
  const [spreadItem, setSpreadItem] = React.useState<Estimates['items'][number] | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);

  const meta = useAsync(() => api.meta(), []);
  const sites = meta.data?.sites || [];
  const est = useAsync(() => api.estimates(siteId!), [siteId], Boolean(siteId));
  const data = est.data && est.data.site.id === siteId ? est.data : null;
  React.useEffect(() => { setDrafts({}); setErrors({}); setGeneral(''); setOpen([]); }, [siteId]);
  const places = data?.places || [];
  React.useEffect(() => { if (data && places.length && !places.some((p) => p.id === url.tower)) setUrl({ tower: places[0].id }); }, [data, places, url.tower, setUrl]);
  const tower = places.find((p) => p.id === url.tower) || null;
  const manage = Boolean(data?.can.manage);

  const saved = React.useMemo(() => {
    const m = new Map<string, number | null>();
    for (const c of data?.cells || []) m.set(keyOf(c.item_id, c.location_id, c.level, c.zone), c.quantity);
    return m;
  }, [data]);
  const text = (k: string) => (k in drafts ? drafts[k] : saved.get(k) === null || saved.get(k) === undefined ? '' : String(saved.get(k)));
  const value = (k: string) => { const v = parse(text(k)); return v !== null && Number.isFinite(v) ? v : 0; };
  const dirtyKeys = Object.keys(drafts).filter((k) => (parse(drafts[k]) ?? null) !== (saved.get(k) ?? null));
  const dirty = new Set(dirtyKeys);

  const cols: Col[] = React.useMemo(() => {
    if (!tower) return [];
    const out: Col[] = [];
    const hasTowerCell = (data?.cells || []).some((c) => c.location_id === tower.id && c.level === null && c.quantity !== null);
    if (!tower.levels.length || hasTowerCell) out.push({ key: '|', level: null, zone: null, label: tower.levels.length ? 'Whole tower' : 'Whole area' });
    for (const l of [...tower.levels].reverse()) {
      out.push({ key: `${l.name}|`, level: l.name, zone: null, label: l.name, hasPours: l.zones.length > 0 });
      if (open.includes(l.name)) for (const z of l.zones) out.push({ key: `${l.name}|${z}`, level: l.name, zone: z, label: z, sub: l.name });
    }
    return out;
  }, [tower, open, data]);

  const items = data?.items || [];
  /** Everything of an item at this tower (whole tower, levels and pours). */
  const rowTotal = (itemId: number) => {
    if (!tower) return 0;
    let t = 0;
    const keys = new Set<string>([...saved.keys(), ...Object.keys(drafts)]);
    for (const k of keys) if (k.startsWith(`${itemId}|${tower.id}|`)) t += value(k);
    return t;
  };
  const pourSum = (itemId: number, level: string) => {
    const l = tower?.levels.find((x) => x.name === level);
    return (l?.zones || []).reduce((a, z) => a + value(keyOf(itemId, tower!.id, level, z)), 0);
  };
  const units = [...new Set((data?.items || []).map((i) => i.unit))];
  const colTotal = (c: Col, unit: string) => items.filter((i) => i.unit === unit).reduce((a, i) => a + value(keyOf(i.id, tower!.id, c.level, c.zone)), 0);
  const unitTotal = (unit: string) => items.filter((i) => i.unit === unit).reduce((a, i) => a + rowTotal(i.id), 0);

  const edit = (k: string, v: string) => {
    setDrafts((d) => ({ ...d, [k]: v.replace(/[^0-9.]/g, '') }));
    if (errors[k]) setErrors((e) => { const n = { ...e }; delete n[k]; return n; });
  };
  const discard = () => { setDrafts({}); setErrors({}); setGeneral(''); };

  async function save() {
    if (!siteId) return;
    setGeneral('');
    const bad = Object.fromEntries(dirtyKeys.filter((k) => !valid(drafts[k])).map((k) => [k, 'A quantity, like 40']));
    setErrors(bad);
    if (Object.keys(bad).length) return;
    const cells: EstimateCell[] = dirtyKeys.map((k) => {
      const [item, loc, level, zone] = k.split('|');
      return { item_id: Number(item), location_id: loc, level: level || null, zone: zone || null, quantity: parse(drafts[k]) };
    });
    setBusy(true);
    try {
      const out = await api.saveCells(siteId, cells);
      est.setData(out);
      setDrafts({});
      showSuccess(`${cells.length} quantit${cells.length > 1 ? 'ies' : 'y'} saved`);
    } catch (err) {
      const f = fieldErrorsOf(err);
      const mapped: Record<string, string> = {};
      const loose: string[] = [];
      for (const [k, v] of Object.entries(f.fields)) {
        const m = k.match(/^cells\.(\d+)\./);
        const c = m ? cells[Number(m[1])] : null;
        if (c) mapped[keyOf(c.item_id, c.location_id, c.level, c.zone)] = v; else loose.push(v);
      }
      setErrors(mapped);
      setGeneral(f.general || loose.join('. ') || (Object.keys(mapped).length ? 'Fix the cells marked in red. Nothing was saved.' : ''));
    } finally { setBusy(false); }
  }

  const toggle = (level: string) => setOpen((o) => (o.includes(level) ? o.filter((x) => x !== level) : [...o, level]));
  const pickTower = (id: string) => setUrl({ tower: id });

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3 pb-20">
      <PageHead title="Estimates" subtitle="Planned quantity of each BOQ item at each level">
        {meta.error && <p className="text-sm text-[var(--tt-danger)]">{meta.error}</p>}
        <SitePicker sites={sites} value={siteId} loading={meta.loading} onChange={(v) => {
          if (v === siteId) return;
          if (!dirtyKeys.length) { setUrl({ site: v, tower: null }); return; }
          setConfirm({ title: 'Leave without saving?', body: `${dirtyKeys.length} changed quantities are not saved yet.`, cta: 'Leave', danger: true, run: () => setUrl({ site: v, tower: null }) });
        }} />
        {places.length > 1 && (
          <Field label="Tower or area">
            <PickOne<string> label="Tower or area" value={tower?.id ?? null} options={places.map((p) => ({ value: p.id, label: p.name }))} onChange={pickTower} />
          </Field>
        )}
      </PageHead>

      {!siteId && !meta.loading && sites.length > 1 && <p className="px-1 text-sm text-fg-muted">Pick a site to plan its quantities.</p>}
      {est.error && <p className="text-sm text-[var(--tt-danger)]">{est.error}</p>}
      {siteId && !data && est.loading && <div className="h-72 animate-pulse rounded-xl bg-bg-subtle" />}

      {data && (!items.length || !places.length) && (
        <div className="rounded-xl border border-line bg-surface">
          <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }}
            title={!items.length ? 'No BOQ items yet' : 'No towers or areas yet'}
            description={!items.length ? 'Add the BOQ first, then plan its quantity at each level here.' : 'Add them in BMS settings › Site setup.'} />
        </div>
      )}

      {data && tower && items.length > 0 && (
        <section className={cx('overflow-auto rounded-xl border border-line bg-surface', est.loading && 'opacity-70')} style={{ maxHeight: 'calc(100vh - 16rem)' }}>
          <table className="border-separate border-spacing-0 text-xs">
            <thead className="sticky top-0 z-20 bg-bg-subtle">
              <tr>
                <th className="sticky left-0 z-30 min-w-[16rem] border-b border-r border-line bg-bg-subtle px-3 py-2 text-left font-semibold text-fg-muted">Item</th>
                {cols.map((c) => (
                  <th key={c.key} className={cx('min-w-[6.5rem] border-b border-line px-1.5 py-2 text-right align-bottom font-semibold', c.zone ? 'bg-surface text-fg-muted' : 'text-fg')}>
                    {c.sub && <span className="block truncate text-[10px] font-normal">{c.sub}</span>}
                    <span className="inline-flex items-center gap-0.5">
                      {c.hasPours && (
                        <button type="button" onClick={() => toggle(c.level!)} aria-expanded={open.includes(c.level!)} title={open.includes(c.level!) ? 'Fold the pours' : 'Show each pour'}
                          className="rounded p-0.5 text-fg-muted hover:bg-surface hover:text-fg">
                          {open.includes(c.level!) ? <ChevronLeft className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
                        </button>
                      )}
                      {c.label}
                    </span>
                  </th>
                ))}
                <th className="sticky right-0 z-30 min-w-[7rem] border-b border-l border-line bg-bg-subtle px-3 py-2 text-right font-semibold text-fg">Total</th>
              </tr>
            </thead>
            <tbody>
              {items.map((i) => (
                <tr key={i.id}>
                  <th scope="row" className="sticky left-0 z-10 border-b border-r border-line/60 bg-surface px-3 py-1.5 text-left font-normal">
                    <span className="flex items-center gap-2">
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-fg">{i.code} <span className="font-normal text-fg-muted">· {i.unit}</span></span>
                        <span className="block max-w-[14rem] truncate text-[11px] text-fg-muted" title={i.description}>{i.description}</span>
                      </span>
                      {manage && <IconBtn label={`Spread a total of ${i.code}`} onClick={() => setSpreadItem(i)}><Split className="h-4 w-4" /></IconBtn>}
                    </span>
                  </th>
                  {cols.map((c) => {
                    const k = keyOf(i.id, tower.id, c.level, c.zone);
                    const err = errors[k];
                    const pours = c.hasPours && !c.zone && !open.includes(c.level!) ? pourSum(i.id, c.level!) : 0;
                    return (
                      <td key={c.key} className={cx('border-b border-line/60 px-1 py-1 align-top', c.zone && 'bg-bg-subtle/40')}>
                        <input value={text(k)} onChange={(e) => edit(k, e.target.value)} readOnly={!manage} inputMode="decimal" aria-label={`${i.code} at ${c.sub ? `${c.sub} ` : ''}${c.label}`}
                          aria-invalid={Boolean(err)} title={err}
                          className={cx('h-9 w-full min-w-0 rounded-md border px-2 text-right tabular-nums outline-none focus:ring-1',
                            err ? 'border-[var(--tt-danger)] focus:ring-[var(--tt-danger)]'
                              : dirty.has(k) ? 'border-fg bg-bg-subtle font-semibold focus:ring-[var(--tt-primary)]'
                                : 'border-transparent bg-transparent hover:border-line focus:border-[var(--tt-primary)] focus:ring-[var(--tt-primary)]',
                            !manage && 'cursor-default hover:border-transparent')} />
                        {pours > 0 && <span className="block px-1 text-right text-[10px] text-fg-muted">+ pours {qtyText(pours)}</span>}
                        {err && <span className="block px-1 text-right text-[10px] font-medium text-[var(--tt-danger)]">{err}</span>}
                      </td>
                    );
                  })}
                  <td className="sticky right-0 z-10 border-b border-l border-line/60 bg-surface px-3 py-1.5 text-right font-semibold tabular-nums text-fg">{qtyText(rowTotal(i.id))}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="sticky bottom-0 z-20 bg-bg-subtle">
              {units.map((u, n) => (
                <tr key={u}>
                  <th className={cx('sticky left-0 z-30 border-r border-line bg-bg-subtle px-3 py-1.5 text-left font-semibold text-fg-muted', n === 0 && 'border-t')}>Total {u}</th>
                  {cols.map((c) => <td key={c.key} className={cx('border-line px-2 py-1.5 text-right font-semibold tabular-nums text-fg', n === 0 && 'border-t')}>{qtyText(colTotal(c, u))}</td>)}
                  <td className={cx('sticky right-0 z-30 border-l border-line bg-bg-subtle px-3 py-1.5 text-right font-bold tabular-nums text-fg', n === 0 && 'border-t')}>{qtyText(unitTotal(u))}</td>
                </tr>
              ))}
            </tfoot>
          </table>
        </section>
      )}
      {data && tower && items.length > 0 && <p className="px-1 text-[11px] text-fg-muted">Totals count the whole of {tower.name}, pours included, one line per unit.</p>}

      {manage && (dirtyKeys.length > 0 || general) && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-4 py-3 shadow-[var(--tt-shadow-md)] backdrop-blur">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-end gap-2">
            <p className="mr-auto text-sm font-semibold text-fg">{dirtyKeys.length} change{dirtyKeys.length === 1 ? '' : 's'} not saved
              {general && <span role="alert" className="block text-xs font-medium text-[var(--tt-danger)]">{general}</span>}
            </p>
            <Btn variant="secondary" onClick={discard} disabled={busy}>Discard</Btn>
            <Btn onClick={() => void save()} loading={busy} disabled={!dirtyKeys.length} className="h-10 px-5">Save</Btn>
          </div>
        </div>
      )}

      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
      {data && siteId && (
        <SpreadDrawer open={Boolean(spreadItem)} siteId={siteId} data={data} item={spreadItem} towerId={tower?.id ?? null} onClose={() => setSpreadItem(null)}
          onDone={(out) => {
            const id = spreadItem?.id;
            setSpreadItem(null);
            est.setData(out);
            setDrafts((d) => Object.fromEntries(Object.entries(d).filter(([k]) => !k.startsWith(`${id}|`))));
          }} />
      )}
    </div>
  );
}
