'use client';

import { Suspense } from 'react';
import { BmsDashboardPage } from '@/features/bms/components/insights/DashboardPage';

export default function Page() {
  return <Suspense><BmsDashboardPage /></Suspense>;
}
