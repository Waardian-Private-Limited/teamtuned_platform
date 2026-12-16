'use client';

import { Suspense } from 'react';
import { PoursPage } from '@/features/bms/components/pours/PoursPage';

export default function Page() {
  return <Suspense><PoursPage /></Suspense>;
}
