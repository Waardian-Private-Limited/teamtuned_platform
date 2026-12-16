'use client';

import { Suspense } from 'react';
import { ProgressPage } from '@/features/bms/components/progress/ProgressPage';

export default function Page() {
  return <Suspense><ProgressPage /></Suspense>;
}
