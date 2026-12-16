'use client';

import { use } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { BillPage } from '@/features/bms/components/billing/BillPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <BillingGuard><BillPage key={id} id={Number(id)} /></BillingGuard>;
}
