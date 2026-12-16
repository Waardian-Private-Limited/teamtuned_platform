'use client';

import { Suspense } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { MeasurementsPage } from '@/features/bms/components/billing/MeasurementsPage';
import { MEASURE_VIEW_PERMS } from '@/features/bms/constants/billing.constants';

export default function Page() {
  return <BillingGuard perms={MEASURE_VIEW_PERMS}><Suspense><MeasurementsPage /></Suspense></BillingGuard>;
}
