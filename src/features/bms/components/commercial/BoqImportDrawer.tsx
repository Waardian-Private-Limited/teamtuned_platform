'use client';

import React from 'react';
import { Download, FileSpreadsheet, Upload } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { Drawer } from '@/components/ui/Drawer';
import { fieldErrorsOf, messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { Btn } from '@/features/performance/components/ui';
import * as api from '../../api/commercial.api';
import type { BoqImportRow } from '../../api/commercial.api';
import { inr } from '../../constants/commercial.constants';
import { downloadTemplate, readBoqFile, type PreviewRow } from './boqExcel';

const COLS: { key: keyof BoqImportRow; label: string; className?: string }[] = [
  { key: 'code', label: 'Item no', className: 'w-20' },
  { key: 'description', label: 'Description' },
  { key: 'unit', label: 'Unit', className: 'w-16' },
  { key: 'rate', label: 'Rate', className: 'w-28 text-right' },
  { key: 'work_type', label: 'Work type', className: 'w-28' },
  { key: 'source', label: 'From pours', className: 'w-24' },
  { key: 'grade', label: 'Grade', className: 'w-16' },
];

const show = (r: BoqImportRow, k: keyof BoqImportRow) => {
  if (k === 'source') return r.source === 'pour' ? 'Yes' : 'No';
  if (k === 'rate') return r.rate === null || r.rate === undefined ? '—' : typeof r.rate === 'number' ? inr(r.rate) : String(r.rate);
  return (r[k] as string | null) || '—';
};

/**
 * Import the BOQ from Excel: download the template, pick the filled file, check the rows, import. Items are matched by
 * item number: new numbers are added, known ones updated. All or nothing: any row the server refuses shows its reason
 * under the cell, and nothing is saved.
 */
export function BoqImportDrawer({ open, siteId, knownCodes, onClose, onDone }: {
  open: boolean; siteId: number; knownCodes: string[]; onClose: () => void; onDone: () => void;
}) {
  const [file, setFile] = React.useState<File | null>(null);
  const [rows, setRows] = React.useState<PreviewRow[]>([]);
  const [missing, setMissing] = React.useState<string[]>([]);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [general, setGeneral] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const input = React.useRef<HTMLInputElement>(null);

  React.useEffect(() => { if (open) { setFile(null); setRows([]); setMissing([]); setErrors({}); setGeneral(''); } }, [open]);

  async function pick(f: File | undefined) {
    if (!f) return;
    setFile(f); setErrors({}); setGeneral('');
    try {
      const out = await readBoqFile(f);
      setRows(out.rows); setMissing(out.missing);
    } catch (e) { setRows([]); setGeneral(`Could not read this file: ${messageOf(e)}`); }
  }

  async function run() {
    setGeneral('');
    setBusy(true);
    try {
      const out = await api.importBoq(siteId, rows.map((r) => r.row));
      showSuccess(`${out.added} added, ${out.updated} updated`);
      onDone();
    } catch (e) {
      const f = fieldErrorsOf(e);
      setErrors(f.fields);
      const loose = Object.entries(f.fields).filter(([k]) => !/^rows\.\d+\./.test(k)).map(([, v]) => v).join('. ');
      setGeneral(f.general || loose || (Object.keys(f.fields).length ? 'Fix the rows marked in red, then import again. Nothing was saved.' : ''));
    } finally { setBusy(false); }
  }

  const known = new Set(knownCodes.map((c) => c.toLowerCase()));
  const updates = rows.filter((r) => known.has(r.row.code.toLowerCase())).length;
  const badRows = new Set(Object.keys(errors).map((k) => Number(k.match(/^rows\.(\d+)\./)?.[1])).filter((n) => !Number.isNaN(n)));
  const canImport = rows.length > 0 && !missing.length;

  return (
    <Drawer open={open} onClose={onClose} title="Import BOQ from Excel" maxWidthClassName="sm:max-w-5xl"
      footer={(
        <div className="flex flex-wrap items-center justify-end gap-2">
          {general && <p role="alert" className="mr-auto text-xs font-medium text-[var(--tt-danger)]">{general}</p>}
          <Btn variant="secondary" onClick={onClose}>Back</Btn>
          <Btn onClick={() => void run()} loading={busy} disabled={!canImport} className="h-10 px-4">{rows.length ? `Import ${rows.length} rows` : 'Import'}</Btn>
        </div>
      )}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-3 rounded-lg border border-line p-3">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-fg sm:text-[13px]">1. Fill the template</p>
            <p className="text-[11px] text-fg-muted">Columns: Item no, Description, Unit, Rate, Work type, Counted from pours (yes/no), Grade.</p>
          </div>
          <Btn variant="secondary" icon={Download} onClick={() => void downloadTemplate()}>Download template</Btn>
        </div>

        <div>
          <p className="mb-1.5 text-xs font-semibold text-fg sm:text-[13px]">2. Pick the filled file</p>
          <button type="button" onClick={() => input.current?.click()}
            onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void pick(e.dataTransfer.files?.[0]); }}
            className={cx('flex min-h-24 w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed p-4 text-center transition-colors hover:bg-bg-subtle',
              missing.length ? 'border-[var(--tt-danger)]' : 'border-line')}>
            {file ? <FileSpreadsheet className="h-6 w-6 text-fg" /> : <Upload className="h-6 w-6 text-fg-muted" />}
            <span className="text-sm font-semibold text-fg">{file ? file.name : 'Choose an Excel or CSV file'}</span>
            <span className="text-[11px] text-fg-muted">{file ? 'Tap to pick another file' : 'or drop it here'}</span>
          </button>
          <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          {missing.length > 0 && <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--tt-danger)]">Missing column{missing.length > 1 ? 's' : ''}: {missing.join(', ')}. Use the template.</p>}
          {file && !missing.length && !rows.length && !general && <p className="mt-1.5 text-xs text-fg-muted">No rows found in this file.</p>}
        </div>

        {rows.length > 0 && (
          <div>
            <p className="mb-1.5 text-xs font-semibold text-fg sm:text-[13px]">
              3. Check the rows <span className="font-normal text-fg-muted">· {rows.length - updates} new, {updates} already in the BOQ (they will be updated)</span>
              {badRows.size > 0 && <span className="font-semibold text-[var(--tt-danger)]"> · {badRows.size} with a problem</span>}
            </p>
            <div className="max-h-[55vh] overflow-auto rounded-lg border border-line">
              <table className="w-full min-w-[760px] border-separate border-spacing-0 text-xs">
                <thead className="sticky top-0 z-10 bg-bg-subtle">
                  <tr>
                    <th className="w-12 border-b border-line px-2 py-2 text-left font-semibold text-fg-muted">Row</th>
                    {COLS.map((c) => <th key={c.key} className={cx('border-b border-line px-2 py-2 text-left font-semibold text-fg-muted', c.className)}>{c.label}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i} className={badRows.has(i) ? 'bg-[var(--tt-danger-soft)]' : undefined}>
                      <td className="border-b border-line/60 px-2 py-1.5 align-top tabular-nums text-fg-muted">
                        {r.line}
                        {known.has(r.row.code.toLowerCase()) && <span className="block text-[10px]">update</span>}
                      </td>
                      {COLS.map((c) => {
                        const err = errors[`rows.${i}.${c.key}`];
                        return (
                          <td key={c.key} className={cx('border-b border-line/60 px-2 py-1.5 align-top', c.className)}>
                            <span className={cx('block rounded px-1', err && 'border border-[var(--tt-danger)]', c.key === 'description' && 'line-clamp-2')}>{show(r.row, c.key)}</span>
                            {err && <span className="mt-0.5 block text-[11px] font-medium text-[var(--tt-danger)]">{err}</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Drawer>
  );
}
