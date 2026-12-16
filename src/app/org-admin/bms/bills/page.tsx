'use client';

import { Suspense } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { BillsPage } from '@/features/bms/components/billing/BillsPage';
import { BILL_VIEW_PERMS } from '@/features/bms/constants/billing.constants';

export default function Page() {
  return <BillingGuard perms={BILL_VIEW_PERMS}><Suspense><BillsPage /></Suspense></BillingGuard>;
}
