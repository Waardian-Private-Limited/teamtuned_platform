'use client';

import { Suspense } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { EstimateVsActualPage } from '@/features/bms/components/commercial/EstimateVsActualPage';

export default function Page() {
  return <CommercialGuard><Suspense><EstimateVsActualPage /></Suspense></CommercialGuard>;
}
