'use client';

import { Suspense } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { ContractsPage } from '@/features/bms/components/commercial/ContractsPage';

export default function Page() {
  return <CommercialGuard><Suspense><ContractsPage /></Suspense></CommercialGuard>;
}
