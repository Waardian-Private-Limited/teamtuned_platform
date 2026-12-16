'use client';

import { Suspense } from 'react';
import { CommercialGuard } from '@/features/bms/components/commercial/parts';
import { ContractFormPage } from '@/features/bms/components/commercial/ContractFormPage';

export default function Page() {
  return <CommercialGuard manage><Suspense><ContractFormPage /></Suspense></CommercialGuard>;
}
