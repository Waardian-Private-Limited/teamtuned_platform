import type { BillDetail } from '../../api/billing.api';
import { BILL_STATUS_LABEL } from '../../constants/billing.constants';
import { totalsRows } from './TotalsTable';

// A bill as an Excel file, built here from GET /bills/:id: the abstract sheet and the totals sheet.

async function xlsx() { return import('xlsx'); }

export async function exportBill(b: BillDetail) {
  const XLSX = await xlsx();
  const payable = b.direction === 'payable';
  const head = ['#', 'Item', 'Description', 'Unit', 'Previous', 'This bill', 'Up to date', ...(payable ? ['Claimed'] : []), 'Rate', 'Amount', 'Flag'];
  const rows = b.lines.map((l, i) => [
    i + 1, l.code || '', l.description, l.unit, l.previous_qty, l.this_qty, l.cumulative_qty, ...(payable ? [l.claimed_qty ?? ''] : []), l.rate, l.amount,
    [l.over_cap ? 'Over the quantity cap' : '', l.over_claim ? 'Claimed more than certified' : ''].filter(Boolean).join('; '),
  ]);
  const info = [
    [`RA bill ${b.ra_no}`, b.number, ...(b.their_number ? ['Their bill', b.their_number] : [])],
    [payable ? 'From' : 'To', b.party.name],
    ['Contract', `${b.contract.number} · ${b.contract.title}`],
    ['Site', b.site.name],
    ['Bill date', b.bill_date, 'Work up to', b.period_to],
    ['Status', BILL_STATUS_LABEL[b.status]],
    [],
  ];
  const gross = b.lines.reduce((a, l) => a + l.amount, 0);
  const abstract = XLSX.utils.aoa_to_sheet([...info, head, ...rows, [], ['', '', 'Total', '', '', '', '', ...(payable ? [''] : []), '', Math.round(gross * 100) / 100]]);
  abstract['!cols'] = [{ wch: 5 }, { wch: 10 }, { wch: 44 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, ...(payable ? [{ wch: 12 }] : []), { wch: 12 }, { wch: 16 }, { wch: 26 }];

  const totals = XLSX.utils.aoa_to_sheet([
    ['', 'Amount (₹)'],
    ...totalsRows(b.totals, b.adjustments).map((r) => [r.label, r.minus ? -r.amount : r.amount]),
    [],
    ['Paid', b.paid],
    ['Due', b.due],
    ...(b.recoveries?.length ? [[], ['Material recovery', 'Quantity', 'Unit', 'Rate (₹)', 'Amount (₹)'], ...b.recoveries.map((r) => [r.material.name, r.excess_qty, r.material.unit, r.rate, r.amount])] : []),
  ]);
  totals['!cols'] = [{ wch: 36 }, { wch: 18 }, { wch: 8 }, { wch: 12 }, { wch: 14 }];

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, abstract, 'Abstract');
  XLSX.utils.book_append_sheet(book, totals, 'Totals');
  XLSX.writeFile(book, `${b.number.replace(/[^a-z0-9-]+/gi, '-')}.xlsx`);
}
