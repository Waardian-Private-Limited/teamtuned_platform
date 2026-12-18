'use client';

import { useCallback, useState } from 'react';
import { messageOf } from '@/lib/api/errors';
import type { BankChoice } from '@/features/downloads/types/downloads.dto';
import { showSuccess } from '@/lib/toast';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import * as api from '../api/payrollRuns.api';
import { toRun } from '../types/payrollRuns.mapper';
import type { Run } from '../types/payrollRuns.model';

export type RunExportKind = 'payslips_zip' | 'payslips_combined' | 'register' | 'register_pdf_a4' | 'register_pdf_a3' | 'register_summary' | 'missed_checkout_lop' | 'bank';
/** Payroll sheet only: week off in its own column instead of inside P.Days. */
export type RunExportOptions = { separateWeekOff?: boolean; banks?: BankChoice };

interface Options {
  month: string;
  onRun: (run: Run) => void;
  onReload: () => void;
}

export function useRunActions({ month, onRun, onReload }: Options) {
  const { track } = useDownloadCenter();
  const [busy, setBusy] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const setError = useCallback((key: string, message: string) => {
    setErrors((prev) => {
      const next = { ...prev };
      if (message) next[key] = message;
      else delete next[key];
      return next;
    });
  }, []);

  const exec = useCallback(
    async (key: string, busyKey: string, fn: () => Promise<void>) => {
      setBusy(busyKey);
      setError(key, '');
      try {
        await fn();
        return true;
      } catch (err) {
        setError(key, messageOf(err));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [setError]
  );

  const start = useCallback(
    (run: Run) =>
      exec(run.key, `${run.key}:start`, async () => {
        await api.startRuns(month, run.subOrganizationId);
        showSuccess(`Payroll started for ${run.companyName}`);
        onReload();
      }),
    [exec, month, onReload]
  );

  const startAll = useCallback(
    () =>
      exec('all', 'all:start', async () => {
        const res = await api.startRuns(month);
        showSuccess(`Payroll started for ${res.runs?.length || 'all'} companies`);
        onReload();
      }),
    [exec, month, onReload]
  );

  const runCall = useCallback(
    (run: Run, action: string, call: () => Promise<Parameters<typeof toRun>[0]>, message: string) =>
      exec(run.key, `${run.key}:${action}`, async () => {
        const dto = await call();
        onRun(toRun(dto));
        showSuccess(message);
        onReload();
      }),
    [exec, onRun, onReload]
  );

  const remove = useCallback(
    (run: Run) =>
      exec(run.key, `${run.key}:delete`, async () => {
        await api.deleteRun(run.id as number);
        showSuccess(`Draft payroll for ${run.companyName} deleted`);
        onReload();
      }),
    [exec, onReload]
  );

  const recompute = useCallback((run: Run) => runCall(run, 'recompute', () => api.recompute(run.id as number), 'Recalculation queued'), [runCall]);
  const finalize = useCallback(
    (run: Run, holdErrors = false) => runCall(run, 'finalize', () => api.finalize(run.id as number, holdErrors), run.finalizeNeedsApproval ? 'Sent for approval' : 'Payroll finalized'),
    [runCall]
  );
  /** Finalizes only `employeeIds` (those with errors are held); the rest stay in the period's open batch. */
  const finalizeSome = useCallback(
    (run: Run, employeeIds: number[], others: number) =>
      runCall(run, 'finalize', () => api.finalize(run.id as number, true, employeeIds),
        `${run.finalizeNeedsApproval ? 'Sent for approval' : 'Finalized'}: ${employeeIds.length} employee${employeeIds.length === 1 ? '' : 's'}${others ? `. ${others} still open in the other batch` : ''}`),
    [runCall]
  );
  const release = useCallback((run: Run) => runCall(run, 'release', () => api.release(run.id as number), 'Payslips generated for all employees except held ones'), [runCall]);

  const reopen = useCallback(
    async (run: Run, reason: string) => {
      setBusy(`${run.key}:reopen`);
      try {
        const dto = await api.reopen(run.id as number, reason);
        onRun(toRun(dto));
        showSuccess('Reopen request sent for approval');
        onReload();
        return null;
      } catch (err) {
        return messageOf(err);
      } finally {
        setBusy(null);
      }
    },
    [onRun, onReload]
  );

  const markPaid = useCallback(
    async (run: Run, paidOn: string, reference: string) => {
      setBusy(`${run.key}:paid`);
      try {
        const dto = await api.markPaid(run.id as number, paidOn, reference.trim());
        onRun(toRun(dto));
        showSuccess('Marked as paid');
        onReload();
        return null;
      } catch (err) {
        return messageOf(err);
      } finally {
        setBusy(null);
      }
    },
    [onRun, onReload]
  );

  const exportRun = useCallback(
    (run: Run, kind: RunExportKind, options?: RunExportOptions) =>
      exec(run.key, `${run.key}:export`, async () => {
        const id = run.id as number;
        const job =
          kind === 'payslips_zip'
            ? await api.exportPayslips(id, 'zip')
            : kind === 'payslips_combined'
              ? await api.exportPayslips(id, 'combined')
              : kind === 'register'
                ? await api.exportRegister(id, !!options?.separateWeekOff)
                : kind === 'register_pdf_a4' || kind === 'register_pdf_a3'
                ? await api.exportRegister(id, false, 'full', kind === 'register_pdf_a3' ? 'A3' : 'A4')
                : kind === 'register_summary'
                ? await api.exportRegister(id, false, 'summary')
                : kind === 'missed_checkout_lop'
                ? await api.exportMissedCheckoutLop(id)
                : await api.exportBankTransfer(id, options?.banks);
        track(job);
      }),
    [exec, track]
  );

  return { busy, errors, start, startAll, remove, recompute, finalize, finalizeSome, release, reopen, markPaid, exportRun };
}
