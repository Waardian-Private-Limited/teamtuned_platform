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
 * Page-level access per BMS part, from permissions (the server checks each request again). `raise`: raise records of the
 * part (QUALITY_RAISE / SAFETY_RAISE or any other right of the part); `view`: every record of the part and its dashboard;
 * `manage`: its settings.
 */
export function useQsAccess() {
  // HR mode does not open BMS (org admins pass), as on the server.
  const { areaAny } = usePermission();
  const rights = (key: 'raisePerms' | 'viewPerms' | 'managePerms') => Object.fromEntries(PART_LIST.map((p) => [p, areaAny(PARTS[p][key])])) as Record<QsPart, boolean>;
  return { raise: rights('raisePerms'), view: rights('viewPerms'), manage: rights('managePerms') };
}
