'use client';

import RouteGuard from '@/components/auth/RouteGuard';
import { QUALITY_PERMS } from '@/features/quality-safety/constants/qs.constants';

/** Quality (dashboard, NCR, snag list): any Quality right (raise, view or manage). The dashboard checks view itself. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredPermissions={QUALITY_PERMS} requireAny fallbackPath="/org-admin">{children}</RouteGuard>;
}
