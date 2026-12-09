'use client';

import { usePathname } from 'next/navigation';
import { usePermission } from '@/lib/hooks/usePermission';
import { QS_MANAGE_PERMS, QS_VIEW_PERMS } from '../constants/qs.constants';

/** `/org-admin/quality-safety` or `/employee/quality-safety`, from the URL: the same pages serve both areas. */
export function useQsBase(): string {
  return (usePathname() || '').startsWith('/employee') ? '/employee/quality-safety' : '/org-admin/quality-safety';
}

/** Page-level access from permissions (the server checks each request again). */
export function useQsAccess() {
  const { canAny } = usePermission();
  return { viewAll: canAny(QS_VIEW_PERMS), manage: canAny(QS_MANAGE_PERMS) };
}
