'use client';

import { Suspense, use } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { ContractFormPage } from '@/features/bms/components/commercial/ContractFormPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CommercialGuard manage><Suspense><ContractFormPage key={id} id={Number(id)} /></Suspense></CommercialGuard>;
}
