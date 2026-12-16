'use client';

import RouteGuard from '@/components/auth/RouteGuard';

/** BMS (site setup, Quality: NCR and snags, Safety: safety observations) needs the feature switched on for the organization. */
export default function BmsLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature="BMS_FEATURE" fallbackPath="/org-admin">{children}</RouteGuard>;
}
