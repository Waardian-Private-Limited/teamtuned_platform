'use client';

import { use } from 'react';
import { BillingGuard } from '@/features/bms/components/billing/parts';
import { MeasurementPage } from '@/features/bms/components/billing/MeasurementPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <BillingGuard><MeasurementPage key={id} id={Number(id)} /></BillingGuard>;
}
