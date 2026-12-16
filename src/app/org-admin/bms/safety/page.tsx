'use client';

import { Suspense } from 'react';
import { QsDashboardPage } from '@/features/quality-safety/components/DashboardPage';

/** The safety dashboard for those who see every safety record; everyone else is sent to its first register. */
export default function Page() {
  return <Suspense><QsDashboardPage part="safety" /></Suspense>;
}
