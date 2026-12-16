'use client';

import { Suspense } from 'react';
import { BoardPage } from '@/features/bms/components/inspections/BoardPage';

export default function Page() {
  return <Suspense><BoardPage /></Suspense>;
}
