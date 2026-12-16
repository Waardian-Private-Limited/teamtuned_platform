'use client';

import { Suspense } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { NormsPage } from '@/features/bms/components/materials/NormsPage';
import { NORM_PERMS } from '@/features/bms/constants/materials.constants';

export default function Page() {
  return <BillingGuard perms={NORM_PERMS}><Suspense><NormsPage /></Suspense></BillingGuard>;
}
