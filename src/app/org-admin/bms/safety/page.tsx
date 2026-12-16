'use client';

import { Suspense } from 'react';
import RouteGuard from '@/components/auth/RouteGuard';
import { SAFETY_PERMS } from '@/features/quality-safety/constants/qs.constants';
import { QsDashboardPage } from '@/features/quality-safety/components/DashboardPage';

/** The safety dashboard for those who see every safety record; everyone else is sent to its first register. */
export default function Page() {
  return (
    // Any Safety right (raise, view or manage). Permits and toolbox talks have their own rights.
    <RouteGuard requiredPermissions={SAFETY_PERMS} requireAny fallbackPath="/org-admin">
      <Suspense><QsDashboardPage part="safety" /></Suspense>
    </RouteGuard>
  );
}
