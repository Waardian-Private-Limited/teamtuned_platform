'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { messageOf } from '@/lib/api/errors';
import { showError, showSuccess } from '@/lib/toast';
import { useDownloadCenter } from '@/features/downloads/context/DownloadCenterContext';
import * as api from '../api/payrollRuns.api';
import { POLL_MS } from '../constants/payrollRuns.constants';
import { toEmployeePay, toRun } from '../types/payrollRuns.mapper';
import type { EmployeePay } from '../types/payrollRuns.model';

/**
 * `preview` names a not-started payroll: the entry is read from its unsaved preview and nothing can be changed.
 * `onRunMoved` is called when the entry now lives in another payroll batch (finalized on its own and joined to the
 * period's finalized batch), so the page can open it there.
 */
export function useEmployeePay(runId: number | null, employeeId: number | null, preview: api.PreviewTarget | null = null, onRunMoved?: (runId: number) => void) {
  const { track } = useDownloadCenter();
  const [data, setData] = useState<EmployeePay | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState<'payslip' | 'recompute' | 'hold' | 'cheque' | 'generate' | 'pay' | null>(null);
  const reqRef = useRef(0);
  const keyRef = useRef('');

  const load = useCallback(async () => {
    if (runId === null || employeeId === null) {
      setLoading(false);
      setError('This payroll entry could not be found.');
      return;
    }
    const req = ++reqRef.current;
    const key = `${runId}:${employeeId}:${preview ? JSON.stringify(preview) : ''}`;
    if (keyRef.current === key) setRefreshing(true);
    else {
      setLoading(true);
      setData(null);
    }
    setError('');
    try {
      const res = toEmployeePay(preview ? await api.getPreviewItem(preview, employeeId) : await api.getItem(runId, employeeId));
      if (req !== reqRef.current) return;
      setData(res);
      keyRef.current = key;
    } catch (err) {
      if (req === reqRef.current) setError(messageOf(err));
    } finally {
      if (req === reqRef.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runId, employeeId, preview?.month, preview?.subOrganizationId, preview?.periodStart, preview?.periodEnd]);

  useEffect(() => {
    load();
  }, [load]);

  const calculating = data ? data.run.compute.state === 'queued' || data.run.compute.state === 'running' : false;

  useEffect(() => {
    if (!calculating || runId === null) return;
    const timer = setInterval(async () => {
      try {
        const run = toRun(await api.getRun(runId));
        if (run.compute.state !== 'queued' && run.compute.state !== 'running') load();
        else setData((d) => (d ? { ...d, run } : d));
      } catch {}
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [calculating, runId, load]);

  const downloadPayslip = useCallback(async () => {
    if (!data || runId === null || employeeId === null) return;
    setBusy('payslip');
    setActionError('');
    try {
      track(await api.exportPayslips(runId, 'combined', [employeeId], true));
    } catch (err) {
      setActionError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }, [data, runId, employeeId, track]);

  const recompute = useCallback(async () => {
    if (runId === null) return;
    setBusy('recompute');
    setActionError('');
    try {
      const run = toRun(await api.recompute(runId));
      setData((d) => (d ? { ...d, run } : d));
      showSuccess('Recalculation queued');
    } catch (err) {
      setActionError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }, [runId]);

  const generatePayslip = useCallback(async () => {
    if (runId === null || employeeId === null) return;
    setBusy('generate');
    setActionError('');
    try {
      const res = await api.generatePayslips(runId, [employeeId]);
      showSuccess(res.generated > 0 ? 'Payslip generated and visible in the app' : 'This payslip is already generated or held');
      await load();
    } catch (err) {
      setActionError(messageOf(err));
    } finally {
      setBusy(null);
    }
  }, [runId, employeeId, load]);

  const setHold = useCallback(
    async (hold: boolean, reason: string) => {
      if (runId === null || employeeId === null) return 'Missing payroll entry';
      setBusy('hold');
      try {
        await api.setHold(runId, employeeId, hold, reason.trim());
        showSuccess(hold ? 'Salary put on hold' : 'Hold released');
        await load();
        return null;
      } catch (err) {
        return messageOf(err);
      } finally {
        setBusy(null);
      }
    },
    [runId, employeeId, load]
  );

  const setCheque = useCallback(
    async (cheque: boolean) => {
      if (runId === null || employeeId === null) return 'Missing payroll entry';
      setBusy('cheque');
      try {
        await api.setPaymentMode(runId, employeeId, cheque ? 'cheque' : null);
        showSuccess(cheque ? 'Salary set to be paid by cheque' : 'Cheque removed: paid as the profile says');
        await load();
      } catch (err) {
        showError(messageOf(err));
      } finally {
        setBusy(null);
      }
    },
    [runId, employeeId, load]
  );

  /**
   * Pays only this salary. In a draft payroll it is finalized first on its own (everyone else stays in the period's open
   * batch) and joins the period's finalized batch; when finalizing needs approval it stops there. `generate` also makes
   * the payslip visible to the employee.
   */
  const paySalary = useCallback(
    async ({ paidOn, reference, generate }: { paidOn: string; reference: string; generate: boolean }) => {
      if (runId === null || employeeId === null || !data) return 'Missing payroll entry';
      setBusy('pay');
      let payRunId = runId;
      try {
        if (data.run.status === 'draft') {
          const run = toRun(await api.finalize(runId, false, [employeeId]));
          payRunId = Number(run.id) || runId;
          if (run.pendingAction) {
            showSuccess('Finalizing this salary was sent for approval. Pay it once it is approved.');
            await load();
            return null;
          }
        }
        await api.markPaid(payRunId, paidOn, reference.trim(), [employeeId]);
        if (generate) await api.generatePayslips(payRunId, [employeeId]);
        showSuccess(generate ? 'Salary paid and payslip generated' : 'Salary marked paid');
        if (payRunId !== runId && onRunMoved) onRunMoved(payRunId);
        else await load();
        return null;
      } catch (err) {
        if (payRunId !== runId && onRunMoved) onRunMoved(payRunId);
        else await load();
        return messageOf(err);
      } finally {
        setBusy(null);
      }
    },
    [runId, employeeId, data, load, onRunMoved]
  );

  return { data, loading, refreshing, error, actionError, busy, calculating, reload: load, downloadPayslip, recompute, generatePayslip, setHold, setCheque, paySalary };
}
