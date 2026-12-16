import type { Reconciliation } from '../../api/materials.api';

// Material reconciliation as an Excel file, built here from GET /materials/reconciliation: the table and the RMC block.

async function xlsx() { return import('xlsx'); }

const note = (r: Reconciliation['items'][number]) => (r.no_norm ? 'No norm' : r.short ? 'Less used than norm' : r.excess > 0 ? 'Used more than allowed' : '');

export async function exportReconciliation(d: Reconciliation, siteName: string) {
  const XLSX = await xlsx();
  const head = ['Contractor', 'Material', 'Unit', 'Theoretical', 'Allowed', 'Wastage %', 'Issued', 'Returned', 'Actual', 'Variance %', 'Excess', 'Already settled', 'To recover', 'Rate (₹)', 'Amount (₹)', 'Note'];
  const rows = d.items.map((r) => [
    r.party?.name || 'Own team', r.material.name, r.unit, r.theoretical, r.allowed, r.wastage_pct, r.issued, r.returned, r.actual,
    r.variance_pct ?? '', r.excess, r.settled, r.to_recover, r.rate, r.amount, note(r),
  ]);
  const total = Math.round(d.items.reduce((a, r) => a + r.amount, 0) * 100) / 100;
  const sheet = XLSX.utils.aoa_to_sheet([
    ['Material reconciliation'], ['Site', siteName], ['Up to', d.to], [],
    head, ...rows, [], ['', '', '', '', '', '', '', '', '', '', '', '', '', 'Total', total],
  ]);
  sheet['!cols'] = [{ wch: 26 }, { wch: 26 }, { wch: 8 }, ...Array.from({ length: 12 }, () => ({ wch: 12 })), { wch: 24 }];

  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Reconciliation');
  if (d.rmc.length) {
    const rmc = XLSX.utils.aoa_to_sheet([
      ['RMC', 'Grade', 'Unit', 'Received', 'Poured', 'Difference', 'Difference %'],
      ...d.rmc.map((r) => [r.material.name, r.material.grade || '', r.material.unit, r.received, r.poured, r.difference, r.difference_pct ?? '']),
    ]);
    rmc['!cols'] = [{ wch: 20 }, { wch: 8 }, { wch: 8 }, { wch: 12 }, { wch: 12 }, { wch: 12 }, { wch: 12 }];
    XLSX.utils.book_append_sheet(book, rmc, 'RMC');
  }
  XLSX.writeFile(book, `material-reconciliation-${siteName.replace(/[^a-z0-9-]+/gi, '-')}-${d.to}.xlsx`);
}
