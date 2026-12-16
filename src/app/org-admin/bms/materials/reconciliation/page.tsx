'use client';

import { Suspense } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { ReconciliationPage } from '@/features/bms/components/materials/ReconciliationPage';
import { MATERIAL_MONEY_PERMS } from '@/features/bms/constants/materials.constants';

export default function Page() {
  return <BillingGuard perms={MATERIAL_MONEY_PERMS}><Suspense><ReconciliationPage /></Suspense></BillingGuard>;
}
