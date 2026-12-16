'use client';

import React from 'react';
import { Building2, ChevronDown, ChevronRight, Plus, Trash2, Wand2 } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showError } from '@/lib/toast';
import { Btn, Card, IconBtn } from '@/features/performance/components/ui';
import { levelsFromCounts, type LevelCounts, type SiteLocation } from '../api/siteLayout.api';

/**
 * A location being edited: levels and zones are typed as comma-separated text and split on save. `levelZonesText`:
 * pours of levels poured differently, per level name (empty = the location's pours).
 */
export type DraftLocation = SiteLocation & { levelsText: string; zonesText: string; levelZonesText?: Record<string, string> };

const split = (s: string) => s.split(',').map((x) => x.trim()).filter(Boolean);

export const toDrafts = (locations: SiteLocation[]): DraftLocation[] =>
  locations.map((l) => ({
    ...l, levelsText: (l.levels || []).join(', '), zonesText: (l.zones || []).join(', '),
    levelZonesText: Object.fromEntries(Object.entries(l.level_zones || {}).map(([k, v]) => [k, v.join(', ')])),
  }));

/** What the server takes: ids kept (blank for a new one), levels and zones as lists. */
export const fromDrafts = (drafts: DraftLocation[]): SiteLocation[] =>
  drafts.map((l) => ({
    id: l.id, name: l.name.trim(), kind: l.kind, levels: split(l.levelsText), zones: split(l.zonesText),
    level_zones: Object.fromEntries(split(l.levelsText).map((lv) => [lv, split(l.levelZonesText?.[lv] || '')]).filter(([, z]) => z.length)),
    start_on: l.kind === 'tower' ? l.start_on ?? null : null, end_on: l.kind === 'tower' ? l.end_on ?? null : null,
  }));

const box = (error?: string) => cx(
  'h-9 w-full rounded-lg border bg-surface px-2.5 text-sm text-fg outline-none transition-colors placeholder:text-fg-subtle focus:ring-1 disabled:bg-bg-subtle disabled:opacity-70',
  error ? 'border-[var(--tt-danger)] focus:ring-[var(--tt-danger)]' : 'border-line focus:border-[var(--tt-primary)] focus:ring-[var(--tt-primary)]',
);
const Err = ({ text }: { text?: string }) => (text ? <p className="mt-1 text-[11px] font-medium text-[var(--tt-danger)]">{text}</p> : null);

function LevelsHelper({ onApply, generate }: { onApply: (levels: string[]) => void; generate: (c: LevelCounts) => Promise<{ levels: string[] }> }) {
  const [open, setOpen] = React.useState(false);
  const [c, setC] = React.useState({ basements: 0, plinths: 1, slabs: 10, terraces: 1 });
  const [busy, setBusy] = React.useState(false);
  if (!open) return <Btn variant="ghost" size="sm" icon={Wand2} onClick={() => setOpen(true)}>From counts</Btn>;
  const apply = async () => {
    setBusy(true);
    try { onApply((await generate(c)).levels); setOpen(false); } catch (e) { showError(messageOf(e)); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-wrap items-end gap-2 rounded-lg border border-line bg-bg-subtle p-2">
      {(['basements', 'plinths', 'slabs', 'terraces'] as const).map((k) => (
        <label key={k} className="text-[11px] font-semibold capitalize text-fg-muted">
          {k}
          <input type="number" inputMode="numeric" min={0} max={200} value={c[k]} aria-label={k} onChange={(e) => setC({ ...c, [k]: Math.max(0, Number(e.target.value) || 0) })}
            className="mt-0.5 block h-9 w-20 rounded-lg border border-line bg-surface px-2 text-right text-sm tabular-nums text-fg outline-none focus:border-[var(--tt-primary)] focus:ring-1 focus:ring-[var(--tt-primary)]" />
        </label>
      ))}
      <Btn size="sm" loading={busy} onClick={apply}>Use</Btn>
      <Btn size="sm" variant="ghost" onClick={() => setOpen(false)}>Cancel</Btn>
    </div>
  );
}

/**
 * Pours for levels poured differently from the rest (raft, basement, podium, terrace). Folded until opened, or open
 * when some level already has its own list. A blank row uses the location's pours.
 */
function LevelPours({ loc, disabled, onChange }: { loc: DraftLocation; disabled?: boolean; onChange: (v: Record<string, string>) => void }) {
  const own = loc.levelZonesText || {};
  const levels = split(loc.levelsText);
  const set = levels.filter((lv) => split(own[lv] || '').length).length;
  const [open, setOpen] = React.useState(set > 0);
  const fallback = loc.zonesText.trim() || 'no pours';
  return (
    <div className="rounded-lg bg-bg-subtle/60 p-2">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-center gap-1.5 text-left text-xs font-semibold text-fg">
        {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        Different pours for some levels
        <span className="font-normal text-fg-muted">{set ? `· ${set} level${set === 1 ? '' : 's'} set` : '· every level uses the pours above'}</span>
      </button>
      {open && (
        <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {levels.map((lv) => (
            <label key={lv} className="grid grid-cols-[5.5rem_1fr] items-center gap-2 text-[11px] font-semibold text-fg-muted">
              <span className="truncate" title={lv}>{lv}</span>
              <input value={own[lv] || ''} disabled={disabled} aria-label={`Pours of ${lv}`} placeholder={fallback}
                onChange={(e) => onChange({ ...own, [lv]: e.target.value })} className={box()} />
            </label>
          ))}
          <p className="text-[11px] text-fg-muted sm:col-span-2">Leave a level blank to use the pours above. Example for a raft: Pour 1, Pour 2, Pour 3, Pour 4.</p>
        </div>
      )}
    </div>
  );
}

/**
 * The site's towers and other areas, each with its levels (floors, slabs) and its pours or zones. Shared by DPR site setup and
 * Quality & Safety settings: the layout is one per site. Controlled; `errors` uses the server's paths (`locations.0.name`).
 */
export function LocationsEditor({ value, onChange, errors = {}, disabled, generateLevels = levelsFromCounts, title = 'Locations', note = 'towers and other areas, with levels and pours' }: {
  value: DraftLocation[];
  onChange: (v: DraftLocation[]) => void;
  errors?: Record<string, string>;
  disabled?: boolean;
  /** Levels from counts. Defaults to the sites endpoint. */
  generateLevels?: (c: LevelCounts) => Promise<{ levels: string[] }>;
  title?: string;
  note?: string;
}) {
  const setLoc = (i: number, patch: Partial<DraftLocation>) => onChange(value.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const add = (kind: SiteLocation['kind']) => onChange([...value, { id: '', name: '', kind, levels: [], zones: [], levelsText: '', zonesText: '' }]);

  return (
    <Card title={title} note={note} right={!disabled ? (
      <div className="flex gap-1.5">
        <Btn variant="secondary" size="sm" icon={Building2} onClick={() => add('tower')}>Tower</Btn>
        <Btn variant="secondary" size="sm" icon={Plus} onClick={() => add('area')}>Area</Btn>
      </div>
    ) : undefined}>
      {!value.length && <p className="text-xs text-fg-muted">No locations. Add the towers (with their slabs) and other areas such as a clubhouse or podium.</p>}
      {errors.locations && <p className="text-xs font-medium text-[var(--tt-danger)]">{errors.locations}</p>}
      <div className="space-y-2.5">
        {value.map((l, i) => {
          const levels = split(l.levelsText).length;
          const zones = split(l.zonesText).length;
          return (
            <div key={i} className="space-y-2 rounded-lg border border-line p-2.5">
              <div className="grid grid-cols-[1fr_auto_auto] items-start gap-2">
                <div>
                  <input value={l.name} disabled={disabled} onChange={(e) => setLoc(i, { name: e.target.value })} aria-label="Location name" aria-invalid={Boolean(errors[`locations.${i}.name`])}
                    placeholder={l.kind === 'tower' ? 'e.g. Tower A' : 'e.g. Clubhouse'} className={box(errors[`locations.${i}.name`])} />
                  <Err text={errors[`locations.${i}.name`]} />
                </div>
                <select value={l.kind} disabled={disabled} onChange={(e) => setLoc(i, { kind: e.target.value as SiteLocation['kind'] })} aria-label="Kind" className="h-9 rounded-lg border border-line bg-surface px-2 text-sm">
                  <option value="tower">Tower</option><option value="area">Area</option>
                </select>
                {!disabled ? <IconBtn label="Remove location" onClick={() => onChange(value.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /></IconBtn> : <span />}
              </div>
              {l.kind === 'tower' && (
                <div className="grid grid-cols-2 gap-2 sm:max-w-md">
                  <label className="text-[11px] font-semibold text-fg-muted">Start
                    <input type="date" value={l.start_on ?? ''} disabled={disabled} aria-label="Tower start" onChange={(e) => setLoc(i, { start_on: e.target.value || null })} className={box(errors[`locations.${i}.start_on`])} />
                    <Err text={errors[`locations.${i}.start_on`]} />
                  </label>
                  <label className="text-[11px] font-semibold text-fg-muted">End
                    <input type="date" value={l.end_on ?? ''} disabled={disabled} aria-label="Tower end" onChange={(e) => setLoc(i, { end_on: e.target.value || null })} className={box(errors[`locations.${i}.end_on`])} />
                    <Err text={errors[`locations.${i}.end_on`]} />
                  </label>
                </div>
              )}
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                <div className="flex-1">
                  <input value={l.levelsText} disabled={disabled} onChange={(e) => setLoc(i, { levelsText: e.target.value })} aria-label="Levels" aria-invalid={Boolean(errors[`locations.${i}.levels`])}
                    placeholder={l.kind === 'tower' ? 'Levels: B1, Plinth, Slab 1, Slab 2, … Terrace' : 'Levels or sub-areas, comma separated'} className={box(errors[`locations.${i}.levels`])} />
                  <Err text={errors[`locations.${i}.levels`]} />
                </div>
                {!disabled && l.kind === 'tower' && <LevelsHelper generate={generateLevels} onApply={(lv) => setLoc(i, { levelsText: lv.join(', ') })} />}
              </div>
              <div>
                <input value={l.zonesText} disabled={disabled} onChange={(e) => setLoc(i, { zonesText: e.target.value })} aria-label="Pours or zones" aria-invalid={Boolean(errors[`locations.${i}.zones`])}
                  placeholder="Pours or zones (optional): Pour 1, Pour 2" className={box(errors[`locations.${i}.zones`])} />
                <Err text={errors[`locations.${i}.zones`]} />
              </div>
              {levels > 0 && <LevelPours loc={l} disabled={disabled} onChange={(levelZonesText) => setLoc(i, { levelZonesText })} />}
              <p className="text-[11px] text-fg-muted">{levels} level{levels === 1 ? '' : 's'}{zones ? ` · ${zones} pour${zones === 1 ? '' : 's'} / zone${zones === 1 ? '' : 's'}` : ''}</p>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
