'use client';

import { useCallback, useState } from 'react';
import * as employeesApi from '../api/employees.api';
import type { EmployeeListItemDto, EmployeeStatus } from '../types/employees.dto';
import { showError, showSuccess } from '@/lib/toast';
import { messageOf } from '@/lib/api/errors';

export type StatusAction = 'activate' | 'skip_onboarding' | 'deactivate' | 'terminate' | 'start_exit' | 'rehire' | 'delete';

export function useEmployeeStatus(refetch: () => Promise<void>, patchLocally: (id: number, status: EmployeeStatus) => void) {
  const [busyId, setBusyId] = useState<number | null>(null);

  const run = useCallback(async (employee: EmployeeListItemDto, action: StatusAction, exit?: { exitDate?: string; reason?: string; recurringEnds?: { id: number; end_month: string }[] }) => {
    setBusyId(employee.id);
    try {
      if (action === 'delete') {
        await employeesApi.deleteEmployee(employee.id);
        showSuccess(`${employee.name} removed`);
      } else {
        const status: EmployeeStatus = action === 'activate' || action === 'skip_onboarding' ? 'Active' : action === 'deactivate' ? 'Inactive' : 'Terminated';
        await employeesApi.changeEmployeeStatus(employee.id, {
          status,
          exit_date: exit?.exitDate,
          reason: exit?.reason,
          ...(exit?.recurringEnds?.length ? { recurring_payout_ends: exit.recurringEnds } : {}),
        });
        patchLocally(employee.id, status);
        showSuccess(action === 'skip_onboarding' ? `${employee.name} is active. Onboarding skipped.` : `${employee.name} is now ${status.toLowerCase()}`);
      }
      await refetch();
      return true;
    } catch (err) {
      showError(messageOf(err));
      return false;
    } finally {
      setBusyId(null);
    }
  }, [refetch, patchLocally]);

  return { busyId, run };
}
