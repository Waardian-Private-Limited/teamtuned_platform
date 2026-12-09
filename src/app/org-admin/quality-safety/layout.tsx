'use client';

import RouteGuard from '@/components/auth/RouteGuard';

/** Quality & Safety (NCR, snags, safety observations) needs the feature switched on for the organization. */
export default function QualitySafetyLayout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature="QUALITY_SAFETY_FEATURE" fallbackPath="/org-admin">{children}</RouteGuard>;
}
