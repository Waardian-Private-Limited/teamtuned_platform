'use client';

import RouteGuard from '@/components/auth/RouteGuard';

/** Permits to work: a BMS part with its own feature. Off for the organization: nobody opens it, org admins included. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature="BMS_PERMITS_FEATURE" fallbackPath="/org-admin">{children}</RouteGuard>;
}
