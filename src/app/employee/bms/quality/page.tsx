'use client';

import { Suspense } from 'react';
import { QsDashboardPage } from '@/features/quality-safety/components/DashboardPage';

/** The quality dashboard for those who see every quality record; everyone else is sent to its first register. */
export default function Page() {
  return <Suspense><QsDashboardPage part="quality" /></Suspense>;
}
