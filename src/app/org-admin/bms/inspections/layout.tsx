'use client';

import RouteGuard from '@/components/auth/RouteGuard';

/** Inspections and the site board: a BMS part with its own feature. Off for the organization: nobody opens it, org admins included. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return <RouteGuard requiredFeature="BMS_INSPECTIONS_FEATURE" fallbackPath="/org-admin">{children}</RouteGuard>;
}
