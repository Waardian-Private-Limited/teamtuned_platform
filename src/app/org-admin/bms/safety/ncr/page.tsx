'use client';

import { Suspense } from 'react';
import RouteGuard from '@/components/auth/RouteGuard';
import { SAFETY_PERMS } from '@/features/quality-safety/constants/qs.constants';
import { RegisterPage } from '@/features/quality-safety/components/RegisterPage';

export default function Page() {
  return (
    // Any Safety right (raise, view or manage). Permits and toolbox talks have their own rights.
    <RouteGuard requiredPermissions={SAFETY_PERMS} requireAny fallbackPath="/org-admin">
      <Suspense><RegisterPage kind="safety_ncr" /></Suspense>
    </RouteGuard>
  );
}
