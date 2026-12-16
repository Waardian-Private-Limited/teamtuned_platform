'use client';

import React from 'react';
import { cx } from '@/theme/tokens';
import { mini, miniHead } from '../billing/parts';

// An archived report's `data.legacy` (the old DPR's progress and billing data, copied as it was) shown readably:
// key / value pairs, nested lists of rows as small tables. Read only; nothing here is edited.

const label = (k: string) => {
  const t = k.replace(/[_-]+/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2').trim();
  return t ? t.charAt(0).toUpperCase() + t.slice(1) : k;
};
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const empty = (v: unknown) => v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);

function Plain({ v }: { v: unknown }) {
  if (v === null || v === undefined || v === '') return <span className="text-fg-muted">—</span>;
  if (typeof v === 'boolean') return <>{v ? 'Yes' : 'No'}</>;
  if (Array.isArray(v)) return <>{v.map((x) => (isObj(x) || Array.isArray(x) ? JSON.stringify(x) : String(x))).join(', ')}</>;
  if (isObj(v)) return <>{Object.entries(v).filter(([, x]) => !empty(x)).map(([k, x]) => `${label(k)}: ${isObj(x) || Array.isArray(x) ? JSON.stringify(x) : String(x)}`).join(' · ')}</>;
  return <>{String(v)}</>;
}

/** A list of rows as a table: one column per key seen. Nested values are written inline. */
function RowsTable({ rows }: { rows: Record<string, unknown>[] }) {
  const keys = Array.from(new Set(rows.flatMap((r) => Object.keys(r)))).filter((k) => rows.some((r) => !empty(r[k])));
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead><tr>{keys.map((k) => <th key={k} className={miniHead}>{label(k)}</th>)}</tr></thead>
        <tbody>{rows.map((r, i) => <tr key={i}>{keys.map((k) => <td key={k} className={mini}><Plain v={r[k]} /></td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Value({ v, depth }: { v: unknown; depth: number }) {
  if (Array.isArray(v) && v.length && v.every(isObj)) return <RowsTable rows={v as Record<string, unknown>[]} />;
  if (isObj(v) && depth < 3) return <Pairs obj={v} depth={depth + 1} />;
  return <Plain v={v} />;
}

function Pairs({ obj, depth }: { obj: Record<string, unknown>; depth: number }) {
  const entries = Object.entries(obj).filter(([, v]) => !empty(v));
  if (!entries.length) return <p className="text-xs text-fg-muted">Nothing recorded.</p>;
  const flat = entries.filter(([, v]) => !isObj(v) && !(Array.isArray(v) && v.some(isObj)));
  const nested = entries.filter(([, v]) => isObj(v) || (Array.isArray(v) && v.some(isObj)));
  return (
    <div className={cx('space-y-3', depth > 0 && 'border-l border-line pl-3')}>
      {flat.length > 0 && (
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2">
          {flat.map(([k, v]) => (
            <div key={k} className="min-w-0">
              <dt className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{label(k)}</dt>
              <dd className="mt-0.5 break-words text-sm text-fg"><Plain v={v} /></dd>
            </div>
          ))}
        </dl>
      )}
      {nested.map(([k, v]) => (
        <div key={k} className="min-w-0 space-y-1.5">
          <p className="text-xs font-semibold text-fg">{label(k)}</p>
          <Value v={v} depth={depth} />
        </div>
      ))}
    </div>
  );
}

/** The old report, one block per kind (progress, billing). */
export function LegacyView({ value }: { value: Record<string, unknown> }) {
  const kinds = Object.entries(value || {}).filter(([, v]) => !empty(v));
  if (!kinds.length) return <p className="text-xs text-fg-muted">Nothing was copied.</p>;
  return (
    <div className="space-y-4">
      {kinds.map(([k, v]) => (
        <section key={k} className="space-y-2">
          <h4 className="text-sm font-bold text-fg">{label(k)}</h4>
          <Value v={v} depth={0} />
        </section>
      ))}
    </div>
  );
}
