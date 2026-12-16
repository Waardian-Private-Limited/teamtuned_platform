'use client';

import RouteGuard from '@/components/auth/RouteGuard';
import { ANY_BMS_PERM } from '@/features/quality-safety/constants/qs.constants';

/** BMS needs the feature switched on for the organization and at least one BMS permission (org admins always pass). */
export default function BmsLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature="BMS_FEATURE" requiredPermissions={ANY_BMS_PERM} requireAny fallbackPath="/org-admin">{children}</RouteGuard>;
}
