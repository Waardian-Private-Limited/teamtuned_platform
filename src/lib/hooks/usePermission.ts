'use client';

import { useCallback, useMemo } from 'react';
import { useAuth } from '@/context/AuthContext';

// Shared permission-gating hook: every feature (departments, roles, ...)
// was re-declaring this same "isOrgAdmin || hasPerm(code)" check inline.
// OrgAdmin/SuperAdmin and HR mode bypass every permission code, matching the
// backend's authorizeOrgAdminOrPermissions.
export function usePermission() {
  const { role, permissions } = useAuth();

  const isOrgAdmin = (role || '') !== 'Employee';

  const permSet = useMemo(
    () => new Set((permissions || []).map((p) => (p || '').toUpperCase())),
    [permissions]
  );

  // HR mode passes every permission check on the server (authMiddleware), so it does here too.
  const isHrMode = permSet.has('HR_MODE');

  const hasPerm = useCallback((code: string) => permSet.has(code.toUpperCase()), [permSet]);
  const hasAnyPerm = useCallback((codes: string[]) => codes.some((c) => permSet.has(c.toUpperCase())), [permSet]);
  const can = useCallback((code: string) => isOrgAdmin || isHrMode || hasPerm(code), [isOrgAdmin, isHrMode, hasPerm]);
  const canAny = useCallback((codes: string[]) => isOrgAdmin || isHrMode || hasAnyPerm(codes), [isOrgAdmin, isHrMode, hasAnyPerm]);
  // Areas opened only by their own permissions (BMS, Data Collection): org admins pass, HR mode does not, as on the server.
  const areaAny = useCallback((codes: string[]) => isOrgAdmin || hasAnyPerm(codes), [isOrgAdmin, hasAnyPerm]);

  return { isOrgAdmin, isHrMode, hasPerm, hasAnyPerm, can, canAny, areaAny };
}
