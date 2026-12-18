import { HAS_OPTIONS, NO_CARRY, NO_VALUE, TOP_ONLY } from '../constants/dc.constants';
import { computeAll } from './calc';
import type { Errors, FieldDef, FieldType, FormSchema, PlaceValue, ShowRule, ShowWhen, Values } from '../types/dc.types';

let counter = 0;
export const uid = () => `f${Date.now().toString(36)}${(counter += 1).toString(36)}${Math.random().toString(36).slice(2, 5)}`;

export function allFields(fields: FieldDef[]): FieldDef[] {
  return fields.flatMap((f) => [f, ...(f.fields ? allFields(f.fields) : [])]);
}

/** Next unused key like text_3 across the whole form. */
export function nextKey(fields: FieldDef[], type: FieldType): string {
  const used = new Set(allFields(fields).map((f) => f.key));
  let n = 1;
  while (used.has(`${type}_${n}`)) n += 1;
  return `${type}_${n}`;
}

export function makeField(type: FieldType, all: FieldDef[], label: string): FieldDef {
  const f: FieldDef = { uid: uid(), key: nextKey(all, type), type, label };
  if (HAS_OPTIONS.has(type)) f.options = [{ value: 'Option 1', label: 'Option 1' }, { value: 'Option 2', label: 'Option 2' }];
  if (type === 'rating') f.config = { max: 5 };
  if (type === 'photo') f.config = { max_files: 1, camera_only: true };
  if (type === 'file') f.config = { max_files: 1 };
  if (type === 'location') f.config = { accuracy_m: 50, inside_site: false };
  if (type === 'group') {
    f.fields = [];
    f.config = { multiple: true, min_rows: 1, max_rows: 20, entry_label: 'Entry' };
  }
  if (type === 'list') f.config = { item_type: 'text', item_label: 'Item', min_items: 0, max_items: 20 };
  if (type === 'reference') f.ref = { url: '', kind: 'pdf' };
  if (type === 'calculated') f.calc = { formula: '', result: 'number', decimals: 0 };
  if (type === 'place') f.config = { sources: ['site'], site_reach: 'mine', other_reach: 'mine', auto: false };
  return f;
}

export function withUids(fields: FieldDef[]): FieldDef[] {
  return fields.map((f) => ({ ...f, uid: f.uid || uid(), fields: f.fields ? withUids(f.fields) : undefined }));
}

export function stripUids(fields: FieldDef[]): FieldDef[] {
  return fields.map(({ uid: _u, fields: kids, ...rest }) => (kids ? { ...rest, fields: stripUids(kids) } : rest) as FieldDef);
}

export const toSchema = (fields: FieldDef[]): FormSchema => ({ version: 1, fields: stripUids(fields) });

export interface Spot { parent: FieldDef | null; list: FieldDef[]; index: number }

export function locate(fields: FieldDef[], id: string): Spot | null {
  for (let i = 0; i < fields.length; i += 1) {
    if (fields[i].uid === id) return { parent: null, list: fields, index: i };
    const kids = fields[i].fields;
    if (kids) {
      const j = kids.findIndex((k) => k.uid === id);
      if (j >= 0) return { parent: fields[i], list: kids, index: j };
    }
  }
  return null;
}

export const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

/** Pure edit helpers: each returns a new top-level array. */
export function insertAt(fields: FieldDef[], field: FieldDef, target: { overId?: string | null; groupId?: string | null; before?: boolean }): FieldDef[] {
  const next = clone(fields);
  if (target.groupId) {
    const at = next.findIndex((f) => f.uid === target.groupId);
    const g = next[at];
    // A subform or place never goes inside a subform: it lands right after it instead.
    if (TOP_ONLY.has(field.type) && g) { next.splice(at + 1, 0, field); return next; }
    if (g?.fields) { g.fields.push(field); return next; }
  }
  if (target.overId) {
    const spot = locate(next, target.overId);
    if (spot) {
      if (spot.parent && TOP_ONLY.has(field.type)) {
        const top = next.findIndex((f) => f.uid === spot.parent!.uid);
        next.splice(top + (target.before ? 0 : 1), 0, field);
      } else spot.list.splice(spot.index + (target.before ? 0 : 1), 0, field);
      return next;
    }
  }
  next.push(field);
  return next;
}

export function moveField(fields: FieldDef[], id: string, target: { overId?: string | null; groupId?: string | null }): FieldDef[] {
  const next = clone(fields);
  const from = locate(next, id);
  if (!from) return fields;
  const [item] = from.list.splice(from.index, 1);
  if (target.groupId && !TOP_ONLY.has(item.type) && target.groupId !== id) {
    const g = next.find((f) => f.uid === target.groupId);
    // "Person cannot change it" is top level only.
    if (g?.fields) { delete item.carryLock; g.fields.push(item); return next; }
  }
  if (target.overId && target.overId !== id) {
    const to = locate(next, target.overId);
    if (to) {
      if (to.parent && TOP_ONLY.has(item.type)) { from.list.splice(from.index, 0, item); return next; }
      // Moving down inside one list lands after the target, moving up lands before it.
      const sameList = to.list === from.list;
      const at = sameList && from.index < to.index ? to.index + 1 : to.index;
      if (to.parent) delete item.carryLock;
      to.list.splice(at, 0, item);
      return next;
    }
  }
  from.list.splice(from.index, 0, item);
  return next;
}

export function shift(fields: FieldDef[], id: string, delta: -1 | 1): FieldDef[] {
  const next = clone(fields);
  const s = locate(next, id);
  if (!s) return fields;
  const to = s.index + delta;
  if (to < 0 || to >= s.list.length) return fields;
  [s.list[s.index], s.list[to]] = [s.list[to], s.list[s.index]];
  return next;
}

export function removeField(fields: FieldDef[], id: string): FieldDef[] {
  const next = clone(fields);
  const s = locate(next, id);
  if (s) s.list.splice(s.index, 1);
  return next;
}

export function patchField(fields: FieldDef[], id: string, patch: Partial<FieldDef>): FieldDef[] {
  const next = clone(fields);
  const s = locate(next, id);
  if (s) s.list[s.index] = { ...s.list[s.index], ...patch };
  return next;
}

/** Fields of the same list above a given one (for show-when). */
export function fieldsAbove(fields: FieldDef[], id: string): FieldDef[] {
  const s = locate(fields, id);
  if (!s) return [];
  return s.list.slice(0, s.index).filter((f) => !NO_VALUE.has(f.type) && f.type !== 'group');
}

/**
 * Fields a required-when may use: every other value field of the same level (the top level, or the same subform),
 * above or below it. Matches the server's checkRules.
 */
export function sameLevel(fields: FieldDef[], id: string): FieldDef[] {
  const s = locate(fields, id);
  if (!s) return [];
  return s.list.filter((f, i) => i !== s.index && !NO_VALUE.has(f.type) && f.type !== 'group');
}

/** Can this field keep its answer from the last entry? */
export const carryable = (f: FieldDef) => !NO_CARRY.has(f.type) && !f.readOnly;

/**
 * Fields a calculated field may use: for a top-level field, the top-level fields above it (subforms too, for
 * SUM/AVG/MIN/MAX/COUNT of a column); inside a subform, the entry's fields above it plus the top-level fields above
 * the subform. Matches the server's check in FormSchema.normalize.
 */
export function calcInputs(fields: FieldDef[], id: string): FieldDef[] {
  const s = locate(fields, id);
  if (!s) return [];
  const usable = (f: FieldDef) => !NO_VALUE.has(f.type);
  const own = s.list.slice(0, s.index).filter(usable);
  if (!s.parent) return own;
  const parentAt = fields.findIndex((f) => f.uid === s.parent!.uid);
  return [...fields.slice(0, parentAt).filter(usable), ...own];
}

/** A copy of `values` with every read-only field (top level and in each subform entry) set to its fixed value. */
export function applyFixed(fields: FieldDef[], values: Values): Values {
  const has = (list: FieldDef[]): boolean => list.some((f) => f.readOnly || (f.fields ? has(f.fields) : false));
  if (!has(fields)) return values;
  const out: Values = { ...values };
  for (const f of fields) {
    if (f.readOnly && f.default !== undefined) out[f.key] = f.default;
    else if (f.type === 'group' && Array.isArray(out[f.key])) out[f.key] = (out[f.key] as Values[]).map((row) => applyFixed(f.fields || [], row || {}));
  }
  return out;
}

/** Values as people see them: fixed values in place, calculated fields worked out (the server does both again on submit). */
export const withCalculated = (fields: FieldDef[], values: Values): Values =>
  computeAll(fields, applyFixed(fields, values), { today: todayIso(), visible: isVisible });

export const isEmpty = (v: unknown) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0);

/** The conditions of a show-when, whichever shape it is stored in. */
export const showRules = (w: ShowWhen | undefined): ShowRule[] => (!w ? [] : 'rules' in w ? w.rules : [w]);
export const showMatch = (w: ShowWhen | undefined): 'all' | 'any' => (w && 'rules' in w && w.match === 'any' ? 'any' : 'all');

/** Same rule as the server: one condition, or several matched all / any. No condition holds. */
export function holds(w: ShowWhen | undefined, values: Values): boolean {
  if (!w) return true;
  const rules = showRules(w);
  return showMatch(w) === 'any' ? rules.some((r) => ruleHolds(r, values)) : rules.every((r) => ruleHolds(r, values));
}

export const isVisible = (f: FieldDef, values: Values): boolean => holds(f.showWhen, values);

/** Required now: always, or while its required-when holds for these answers (the same level's values). */
export const isRequired = (f: FieldDef, values: Values): boolean => Boolean(f.required || (f.requiredWhen && holds(f.requiredWhen, values)));

/** A place answer ({ type, id }). */
export const isPlaceValue = (v: unknown): v is PlaceValue => {
  const p = v as PlaceValue | null;
  return Boolean(p && typeof p === 'object' && !Array.isArray(p) && (p.type === 'site' || p.type === 'other') && p.id !== undefined);
};

/**
 * Same as the server's Match.ruleHolds. A place answer is compared as its kind ("site" / "other"), or as one place
 * ("site:98") when the rule's value names one; `in` matches any item by either form. filled / empty as usual.
 */
export function ruleHolds(w: ShowRule, values: Values): boolean {
  let v = values[w.field];
  if (isPlaceValue(v) && w.op !== 'filled' && w.op !== 'empty') {
    const kind = v.type;
    const one = `${kind}:${Number(v.id)}`;
    if (w.op === 'in' && Array.isArray(w.value)) return w.value.map(String).some((x) => x === kind || x === one);
    v = String(w.value ?? '').includes(':') ? one : kind;
  }
  switch (w.op) {
    case 'filled': return !isEmpty(v);
    case 'empty': return isEmpty(v);
    case 'neq': return String(v ?? '') !== String(w.value ?? '');
    case 'gt': return Number(v) > Number(w.value);
    case 'lt': return Number(v) < Number(w.value);
    case 'in': return Array.isArray(w.value) ? w.value.map(String).includes(String(v)) : false;
    default: return Array.isArray(v) ? v.map(String).includes(String(w.value)) : String(v ?? '') === String(w.value ?? '');
  }
}

/** Quick checks before sending; the server runs the full validation and its messages are shown the same way. */
export function validate(fields: FieldDef[], values: Values, prefix = ''): Errors {
  const errors: Errors = {};
  let sectionShown = true;
  for (const f of fields) {
    if (f.type === 'section') { sectionShown = isVisible(f, values); continue; }
    if (!sectionShown || NO_VALUE.has(f.type) || f.type === 'calculated' || f.readOnly || !isVisible(f, values)) continue;
    const path = prefix ? `${prefix}.${f.key}` : f.key;
    const v = values[f.key];
    if (f.type === 'group') {
      const rows = Array.isArray(v) ? (v as Values[]) : [];
      const min = Math.max(isRequired(f, values) ? 1 : 0, f.config?.min_rows || 0);
      const entry = (f.config?.entry_label || 'entry').toLowerCase();
      if (rows.length < min) errors[path] = `Add at least ${min} ${entry}${min === 1 ? '' : 's'}`;
      rows.forEach((row, i) => Object.assign(errors, validate(f.fields || [], row, `${path}[${i}]`)));
      continue;
    }
    if (f.type === 'list') {
      const items = (Array.isArray(v) ? v : []).filter((x) => x !== '' && x !== null && x !== undefined);
      const min = Math.max(isRequired(f, values) ? 1 : 0, f.config?.min_items || 0);
      if (items.length < min) errors[path] = `Add at least ${min} ${(f.config?.item_label || 'item').toLowerCase()}${min === 1 ? '' : 's'}`;
      else if (f.config?.item_type === 'number' && items.some((x) => !Number.isFinite(Number(x)))) errors[path] = 'Every item must be a number';
      continue;
    }
    if (isEmpty(v)) { if (isRequired(f, values)) errors[path] = 'This is required'; continue; }
    if (f.type === 'place') { if (!placeOk(f, v)) errors[path] = 'Choose a place'; continue; }
    if ((f.type === 'number' || f.type === 'currency') && !Number.isFinite(Number(v))) errors[path] = 'Enter a number';
    else if ((f.type === 'number' || f.type === 'currency') && f.validation?.min !== undefined && Number(v) < f.validation.min) errors[path] = `Must be ${f.validation.min} or more`;
    else if ((f.type === 'number' || f.type === 'currency') && f.validation?.max !== undefined && Number(v) > f.validation.max) errors[path] = `Must be ${f.validation.max} or less`;
  }
  return errors;
}

/** A place answer the server accepts: one of the field's sources and a positive id. */
export function placeOk(f: FieldDef, v: unknown): boolean {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
  const p = v as PlaceValue;
  const id = Number(p.id);
  return (f.config?.sources || ['site']).includes(p.type) && Number.isInteger(id) && id > 0;
}

/** The form's place field (top level, at most one), or null. */
export const placeFieldOf = (fields: FieldDef[]): FieldDef | null => fields.find((f) => f.type === 'place') || null;

/** "site:12" for the prefill query, or null when no place is chosen. */
export const placeToken = (v: unknown): string | null => {
  const p = v as PlaceValue | null | undefined;
  return p && typeof p === 'object' && (p.type === 'site' || p.type === 'other') && Number(p.id) > 0 ? `${p.type}:${Number(p.id)}` : null;
};

/** Does any field keep its answer from last time? (Only top-level marks count, like the server's Carry.any.) */
export const hasCarry = (fields: FieldDef[]): boolean => fields.some((f) => f.carry && !f.readOnly);

/** The answers of the carried fields, to put back on Undo. */
export function carriedPart(fields: FieldDef[], values: Values): Values {
  const out: Values = {};
  for (const f of fields) if (f.carry && !f.readOnly && values[f.key] !== undefined) out[f.key] = values[f.key];
  return out;
}

/**
 * Puts the last entry's carried answers into `values`: every carried field takes the answer from `carried`, or is
 * cleared when the answer has none (a carried subform's entries are replaced as a whole). Other answers stay.
 */
export function applyCarried(fields: FieldDef[], values: Values, carried: Values): Values {
  const out: Values = { ...values };
  for (const f of fields) {
    if (!f.carry || f.readOnly) continue;
    if (carried[f.key] !== undefined) out[f.key] = clone(carried[f.key]);
    else delete out[f.key];
  }
  return out;
}

/**
 * Puts a GET /me/prefill answer into `values`. `carried`: a fresh entry, so every carried field takes the kept value
 * (or is cleared, see applyCarried). `restore`: answers to put back in fields that were locked and no longer are (an
 * entry opened from a draft keeps its own answers). Locked keys always take the kept value, whatever was there.
 */
export function mergePrefill(fields: FieldDef[], values: Values, kept: Values, locked: string[], o: { carried: boolean; restore?: Values }): Values {
  const out = o.carried ? applyCarried(fields, values, kept) : { ...values };
  if (!o.carried && o.restore) {
    for (const k of Object.keys(o.restore)) {
      if (locked.includes(k)) continue;
      if (o.restore[k] === undefined) delete out[k]; else out[k] = clone(o.restore[k]);
    }
  }
  for (const k of locked) if (kept[k] !== undefined) out[k] = clone(kept[k]);
  return out;
}

/** Undo of "Filled from the entry of…": puts back the carried answers from before, never touching locked fields. */
export const undoCarried = (fields: FieldDef[], values: Values, before: Values, locked: string[]): Values =>
  applyCarried(fields.filter((f) => !locked.includes(f.key)), values, before);

export function newUuid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = (Math.random() * 16) | 0; return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16); });
}

export const todayIso = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
export const addDaysIso = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00`); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

/** Maps the server's error paths (fields[2].fields[0].options) to the uids of the fields at fault. */
export function errorUids(fields: FieldDef[], errors: Errors): Set<string> {
  const out = new Set<string>();
  for (const path of Object.keys(errors)) {
    const m = /^fields\[(\d+)\](?:\.fields\[(\d+)\])?/.exec(path);
    if (!m) continue;
    const top = fields[Number(m[1])];
    const hit = m[2] !== undefined ? top?.fields?.[Number(m[2])] : top;
    if (hit?.uid) out.add(hit.uid);
  }
  return out;
}
