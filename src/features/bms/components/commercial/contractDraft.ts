import type { BillingMode, ContractBody, ContractDetail, Direction } from '../../api/commercial.api';
import { numOrNull } from '../../constants/commercial.constants';
import { numStr } from './parts';

// The contract form as text (so empty boxes stay empty), from a saved contract and back to the API body.

export interface ItemDraft {
  boq_item_id: number;
  rate: string;
  /** Empty: the contract's start date. */
  from_date: string;
  cap: string;
  /** The newest saved rate of an item already in the contract. A changed rate asks from which date. */
  base?: { rate: number; from_date: string };
}

export interface Draft {
  site_id: number | null;
  direction: Direction;
  party_id: number | null;
  title: string;
  number: string;
  billing_mode: BillingMode;
  items: ItemDraft[];
  level_value: string;
  level_values: Record<string, string>;
  /** stage id → share in % (empty: not in the contract). */
  stages: Record<number, string>;
  retention_pct: string;
  retention_terms: string;
  advance_amount: string;
  advance_recovery_pct: string;
  gst_pct: string;
  tds_pct: string;
  start_date: string;
  end_date: string;
  location_ids: string[];
  work_types: string[];
  note: string;
}

export const newDraft = (siteId: number | null, direction: Direction, today: string): Draft => ({
  site_id: siteId, direction, party_id: null, title: '', number: '', billing_mode: 'item', items: [], level_value: '', level_values: {}, stages: {},
  retention_pct: '5', retention_terms: '', advance_amount: '', advance_recovery_pct: '', gst_pct: '18', tds_pct: direction === 'payable' ? '1' : '0',
  start_date: today, end_date: '', location_ids: [], work_types: [], note: '',
});

export const draftOf = (c: ContractDetail): Draft => ({
  site_id: c.site.id, direction: c.direction, party_id: c.party.id, title: c.title, number: c.number, billing_mode: c.billing_mode,
  items: c.items.map((i) => {
    const base = i.rates[0];
    return { boq_item_id: i.boq_item_id, rate: numStr(base?.rate ?? i.rate_today), from_date: base?.from_date || '', cap: numStr(i.quantity_cap), base: base ? { ...base } : undefined };
  }),
  level_value: numStr(c.level_value),
  level_values: Object.fromEntries(Object.entries(c.level_values || {}).map(([k, v]) => [k, numStr(v)])),
  stages: Object.fromEntries(c.stages.map((s) => [s.stage_id, numStr(s.pct)])),
  retention_pct: numStr(c.retention_pct), retention_terms: c.retention_terms || '', advance_amount: c.advance_amount ? numStr(c.advance_amount) : '',
  advance_recovery_pct: c.advance_recovery_pct ? numStr(c.advance_recovery_pct) : '', gst_pct: numStr(c.gst_pct), tds_pct: numStr(c.tds_pct),
  start_date: c.start_date || '', end_date: c.end_date || '', location_ids: c.location_ids || [], work_types: c.work_types || [], note: c.note || '',
});

/** Stage ids sent, in the order of `order` (the form's stage list): maps `stages.<i>` errors back to a stage. */
export const sentStages = (d: Draft, order: number[]) => order.filter((id) => (d.stages[id] ?? '').trim() !== '');

export function bodyOf(d: Draft, stageOrder: number[]): ContractBody {
  const byItem = d.billing_mode !== 'stage';
  const byStage = d.billing_mode !== 'item';
  return {
    site_id: d.site_id!,
    direction: d.direction,
    party_id: d.party_id,
    title: d.title.trim(),
    number: d.number.trim(),
    billing_mode: d.billing_mode,
    work_types: d.work_types,
    location_ids: d.location_ids.length ? d.location_ids : null,
    level_value: byStage ? numOrNull(d.level_value) : null,
    level_values: byStage ? Object.fromEntries(Object.entries(d.level_values).filter(([, v]) => v.trim() !== '').map(([k, v]) => [k, Number(v)])) : {},
    retention_pct: numOrNull(d.retention_pct),
    retention_terms: d.retention_terms.trim(),
    advance_amount: numOrNull(d.advance_amount),
    advance_recovery_pct: numOrNull(d.advance_recovery_pct),
    gst_pct: numOrNull(d.gst_pct),
    tds_pct: numOrNull(d.tds_pct),
    start_date: d.start_date || null,
    end_date: d.end_date || null,
    note: d.note.trim(),
    items: byItem ? d.items.map((i) => ({ boq_item_id: i.boq_item_id, rate: numOrNull(i.rate), from_date: i.from_date || null, quantity_cap: numOrNull(i.cap) })) : [],
    stages: byStage ? sentStages(d, stageOrder).map((id) => ({ stage_id: id, pct: numOrNull(d.stages[id]) })) : [],
  };
}

const STEP1 = ['site_id', 'direction', 'party_id', 'title', 'number'];
const STEP2 = ['billing_mode', 'items', 'stages', 'level_value', 'level_values'];
/** Which step shows an error key (0, 1 or 2). */
export const stepOf = (key: string) => (STEP1.includes(key) ? 0 : STEP2.some((k) => key === k || key.startsWith(`${k}.`)) ? 1 : 2);
