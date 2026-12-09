'use client';

import { Suspense } from 'react';
import { QsDashboardPage } from '@/features/quality-safety/components/DashboardPage';

/** Dashboard for QS_VIEW / QS_MANAGE / QS_ADMIN; everyone else is sent to the NCR register. */
export default function Page() {
  return <Suspense><QsDashboardPage /></Suspense>;
}
