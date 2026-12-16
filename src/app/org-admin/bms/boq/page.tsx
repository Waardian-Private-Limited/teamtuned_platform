'use client';

import { Suspense } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { BoqPage } from '@/features/bms/components/commercial/BoqPage';

export default function Page() {
  return <CommercialGuard><Suspense><BoqPage /></Suspense></CommercialGuard>;
}
