'use client';

import RouteGuard from '@/components/auth/RouteGuard';
import { ANY_DC_PERM, DC_FEATURE } from '@/features/data-collection/constants/dc.constants';

/** Data Collection needs the feature switched on and at least one Data Collection permission (org admins always pass). Pages that manage keep their own stricter guard. */
export default function DataCollectionLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature={DC_FEATURE} requiredPermissions={ANY_DC_PERM} requireAny fallbackPath="/org-admin">{children}</RouteGuard>;
}
