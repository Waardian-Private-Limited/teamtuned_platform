'use client';

import { use } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { ContractPage } from '@/features/bms/components/commercial/ContractPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CommercialGuard><ContractPage key={id} id={Number(id)} /></CommercialGuard>;
}
