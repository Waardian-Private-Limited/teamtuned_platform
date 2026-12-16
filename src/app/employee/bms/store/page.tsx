'use client';

import { Suspense } from 'react';
import { StoreGuard } from '@/features/bms/components/store/parts';
import { StorePage } from '@/features/bms/components/store/StorePage';

export default function Page() {
  return <StoreGuard><Suspense><StorePage /></Suspense></StoreGuard>;
}
