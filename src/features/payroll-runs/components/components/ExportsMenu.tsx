'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Clock, Download, FileArchive, FileText, Landmark, Sheet } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { BankSheetDialog } from '@/features/downloads/components/BankSheetDialog';
import * as api from '../../api/payrollRuns.api';
import type { RunExportKind, RunExportOptions } from '../../hooks/useRunActions';
import type { Run } from '../../types/payrollRuns.model';
import { actionBtn, Spinner } from './controls';

const FROZEN = new Set(['finalized', 'paid']);
const MENU_W = 256;

export function ExportsMenu({ run, busy, onExport }: { run: Run; busy: boolean; onExport: (kind: RunExportKind, options?: RunExportOptions) => void }) {
  const [open, setOpen] = React.useState(false);
  // Payroll sheet: week off sits inside P.Days unless this is ticked.
  const [separateWeekOff, setSeparateWeekOff] = React.useState(false);
  // Bank sheet opens a popup first to pick which banks to keep.
  const [bankOpen, setBankOpen] = React.useState(false);
  const rootRef = React.useRef<HTMLDivElement>(null);
  const triggerRef = React.useRef<HTMLButtonElement>(null);
  const menuRef = React.useRef<HTMLDivElement>(null);
  // The menu lives in a portal with fixed position, so a table or card with overflow never clips it;
  // it opens upward when there is no room below.
  const [pos, setPos] = React.useState<{ top: number; left: number } | null>(null);

  React.useLayoutEffect(() => {
    if (!open || !triggerRef.current) return;
    const place = () => {
      const r = triggerRef.current!.getBoundingClientRect();
      const h = menuRef.current?.offsetHeight ?? 320;
      let top = r.bottom + 6;
      if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
      setPos({ top, left: Math.min(Math.max(8, r.right - MENU_W), window.innerWidth - MENU_W - 8) });
    };
    place();
    const raf = requestAnimationFrame(place); // again once the menu has its real height
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (rootRef.current?.contains(t) || menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  // Before finalize the bank sheet is a draft (its title says so); figures can still change on recalculation.
  const bankFinal = FROZEN.has(run.status);
  const items: Array<{ kind: RunExportKind; label: string; hint: string; icon: React.ReactNode; disabled?: boolean }> = [
    { kind: 'payslips_zip', label: 'Payslips (ZIP)', hint: 'One PDF per employee', icon: <FileArchive className="h-4 w-4" /> },
    { kind: 'payslips_combined', label: 'Payslips (single PDF)', hint: 'All payslips in one file', icon: <FileText className="h-4 w-4" /> },
    { kind: 'register', label: 'Payroll sheet', hint: 'Site-wise paysheet with totals', icon: <Sheet className="h-4 w-4" /> },
    { kind: 'register_pdf_a4', label: 'Payroll sheet (PDF, A4)', hint: 'Print-ready, all columns on the page', icon: <FileText className="h-4 w-4" /> },
    { kind: 'register_pdf_a3', label: 'Payroll sheet (PDF, A3)', hint: 'Bigger print on A3 paper', icon: <FileText className="h-4 w-4" /> },
    { kind: 'register_summary', label: 'Payroll summary', hint: 'Days only: P.Days, absent, leave, LOP, payable', icon: <Sheet className="h-4 w-4" /> },
    { kind: 'missed_checkout_lop', label: 'Missed check-out LOP', hint: 'Employees who lost pay for not checking out', icon: <Clock className="h-4 w-4" /> },
    { kind: 'bank', label: 'Bank sheet', hint: bankFinal ? 'Bank account salary list' : 'Draft: amounts may change until finalize', icon: <Landmark className="h-4 w-4" /> },
  ];

  return (
    <div ref={rootRef} className="relative">
      <button ref={triggerRef} type="button" className={actionBtn.secondary} aria-haspopup="menu" aria-expanded={open} disabled={busy} onClick={() => setOpen((v) => !v)}>
        {busy ? <Spinner /> : <Download className="h-3.5 w-3.5" />}
        <span>Exports</span>
        <ChevronDown className={cx('h-3.5 w-3.5 text-fg-muted transition-transform duration-150', open && 'rotate-180')} />
      </button>
      {open && typeof document !== 'undefined' && createPortal(
        <div
          ref={menuRef}
          role="menu"
          style={{ position: 'fixed', top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: MENU_W, zIndex: 70 }}
          className="tt-fade-in overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-[var(--tt-shadow-lg)]"
        >
          {items.map((it) => (
            <button
              key={it.kind}
              type="button"
              role="menuitem"
              disabled={it.disabled}
              onClick={() => {
                setOpen(false);
                if (it.kind === 'bank') return setBankOpen(true);
                onExport(it.kind, it.kind === 'register' ? { separateWeekOff } : undefined);
              }}
              className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-bg-subtle disabled:cursor-not-allowed disabled:opacity-45 disabled:hover:bg-transparent"
            >
              <span className="mt-0.5 text-fg-muted">{it.icon}</span>
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-fg">{it.label}</span>
                <span className="block text-[11px] text-fg-muted">{it.hint}</span>
              </span>
            </button>
          ))}
          <label className="flex cursor-pointer items-center gap-2 border-t border-line px-2.5 py-2 text-xs text-fg">
            <input
              type="checkbox"
              className="h-4 w-4 cursor-pointer rounded border-line-strong accent-[var(--tt-primary)]"
              checked={separateWeekOff}
              onChange={(e) => setSeparateWeekOff(e.target.checked)}
            />
            <span>Payroll sheet: keep Week Off separate</span>
          </label>
          <p className="border-t border-line px-2.5 pb-1.5 pt-2 text-[11px] text-fg-muted">Files are prepared in the Download Centre.</p>
        </div>,
        document.body
      )}
      <BankSheetDialog
        open={bankOpen}
        subtitle={`${run.companyName} · ${run.periodLabel}${bankFinal ? '' : ' · draft, amounts may change until finalize'}`}
        onClose={() => setBankOpen(false)}
        load={() => api.bankSheetBanks(run.id as number)}
        onExport={async (banks) => {
          onExport('bank', { banks });
          return null;
        }}
      />
    </div>
  );
}
