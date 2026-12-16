'use client';

import { usePathname } from 'next/navigation';
import { usePermission } from '@/lib/hooks/usePermission';
import { PART_LIST, PARTS } from '../constants/qs.constants';
import type { QsPart } from '../types/qs.types';

/** `/org-admin/bms` or `/employee/bms`, from the URL: the same pages serve both areas. */
export function useQsBase(): string {
  return (usePathname() || '').startsWith('/employee') ? '/employee/bms' : '/org-admin/bms';
}

/**
 * Page-level access per BMS part, from permissions (the server checks each request again). `view`: every record of the
 * part and its dashboard; `manage`: its settings.
 */
export function useQsAccess() {
  const { canAny } = usePermission();
  const rights = (key: 'viewPerms' | 'managePerms') => Object.fromEntries(PART_LIST.map((p) => [p, canAny(PARTS[p][key])])) as Record<QsPart, boolean>;
  return { view: rights('viewPerms'), manage: rights('managePerms') };
}
