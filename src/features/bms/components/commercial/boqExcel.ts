import type { BoqImportRow, BoqItem } from '../../api/commercial.api';

// The BOQ as an Excel sheet: the template, the export (same columns, so an export can be edited and imported back),
// and reading a filled sheet into import rows.

export const BOQ_COLUMNS = ['Item no', 'Description', 'Unit', 'Rate', 'Work type', 'Counted from pours (yes/no)', 'Grade'] as const;

type Key = keyof BoqImportRow;
const HEADER_KEYS: [Key, string[]][] = [
  ['code', ['itemno', 'itemnumber', 'item', 'no', 'code', 'srno', 'slno', 'boqno']],
  ['description', ['description', 'desc', 'work', 'itemdescription', 'particulars']],
  ['unit', ['unit', 'uom', 'units']],
  ['rate', ['rate', 'rates', 'price', 'unitrate']],
  ['work_type', ['worktype', 'type', 'trade']],
  ['source', ['countedfrompoursyesno', 'countedfrompours', 'frompours', 'pour', 'pours']],
  ['grade', ['grade', 'concretegrade']],
];
const squash = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const keyOf = (header: string): Key | null => {
  const h = squash(header);
  return HEADER_KEYS.find(([, a]) => a.includes(h))?.[0] ?? null;
};

/** One row as read, before sending: shown in the preview. */
export interface PreviewRow { line: number; row: BoqImportRow }

async function xlsx() { return import('xlsx'); }

export async function downloadTemplate() {
  const XLSX = await xlsx();
  const sheet = XLSX.utils.aoa_to_sheet([
    [...BOQ_COLUMNS],
    ['1.1', 'RCC M25 in slabs and beams', 'm³', 5200, 'Concrete', 'yes', 'M25'],
    ['2.1', 'Brick masonry 230 mm', 'm²', 950, 'Brickwork', 'no', ''],
  ]);
  sheet['!cols'] = [{ wch: 10 }, { wch: 44 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 8 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'BOQ');
  XLSX.writeFile(book, 'boq-template.xlsx');
}

export async function exportBoq(items: BoqItem[], siteName: string) {
  const XLSX = await xlsx();
  const rows = items.map((i) => [i.code, i.description, i.unit, i.rate ?? '', i.work_type || '', i.source === 'pour' ? 'yes' : 'no', i.grade || '', i.estimate, i.amount ?? '']);
  const total = items.reduce((a, i) => a + (i.amount || 0), 0);
  const sheet = XLSX.utils.aoa_to_sheet([[...BOQ_COLUMNS, 'Estimate quantity', 'Amount'], ...rows, [], ['', 'Total', '', '', '', '', '', '', total]]);
  sheet['!cols'] = [{ wch: 10 }, { wch: 44 }, { wch: 8 }, { wch: 12 }, { wch: 16 }, { wch: 26 }, { wch: 8 }, { wch: 16 }, { wch: 16 }];
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'BOQ');
  const safe = siteName.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'site';
  XLSX.writeFile(book, `boq-${safe}.xlsx`);
}

/** The first sheet as import rows. Unknown columns are ignored; blank rows dropped. `missing`: template columns not found. */
export async function readBoqFile(file: File): Promise<{ rows: PreviewRow[]; missing: string[] }> {
  const XLSX = await xlsx();
  const book = XLSX.read(await file.arrayBuffer(), { type: 'array' });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) return { rows: [], missing: [...BOQ_COLUMNS] };
  const raw = XLSX.utils.sheet_to_json<unknown[]>(sheet, { header: 1, defval: '', raw: true, blankrows: false });
  const headerAt = raw.findIndex((r) => r.some((c) => keyOf(String(c)) === 'code'));
  if (headerAt < 0) return { rows: [], missing: [...BOQ_COLUMNS] };
  const keys = raw[headerAt].map((h) => keyOf(String(h)));
  const found = new Set(keys.filter(Boolean));
  const missing = (['code', 'description', 'unit'] as Key[]).filter((k) => !found.has(k)).map((k) => BOQ_COLUMNS[HEADER_KEYS.findIndex(([x]) => x === k)]);
  const rows: PreviewRow[] = [];
  raw.slice(headerAt + 1).forEach((r, i) => {
    const cell = (k: Key) => { const j = keys.indexOf(k); return j >= 0 ? r[j] : ''; };
    const text = (k: Key) => String(cell(k) ?? '').trim();
    if (!text('code') && !text('description')) return; // blank or a totals line
    if (squash(text('description')) === 'total' && !text('code')) return;
    const rateRaw = cell('rate');
    const rateText = String(rateRaw ?? '').replace(/[₹,\s]/g, '');
    const pour = /^(y|yes|true|1|pour|pours)$/i.test(text('source'));
    rows.push({
      line: headerAt + i + 2,
      row: {
        code: text('code'),
        description: text('description'),
        unit: text('unit'),
        // A rate that is not a number goes as written, so the server can say what is wrong with it.
        rate: rateText === '' ? null : (Number.isFinite(Number(rateText)) ? Number(rateText) : (rateText as unknown as number)),
        work_type: text('work_type') || null,
        source: pour ? 'pour' : 'entered',
        grade: pour ? text('grade').toUpperCase() || null : null,
      },
    });
  });
  return { rows, missing };
}
