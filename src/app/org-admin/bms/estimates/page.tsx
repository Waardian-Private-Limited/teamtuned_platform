'use client';

import { Suspense } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { EstimatesPage } from '@/features/bms/components/commercial/EstimatesPage';

export default function Page() {
  return <CommercialGuard><Suspense><EstimatesPage /></Suspense></CommercialGuard>;
}
