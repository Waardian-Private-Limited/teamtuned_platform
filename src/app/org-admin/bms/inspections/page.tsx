'use client';

import { Suspense } from 'react';
import { InspectionsPage } from '@/features/bms/components/inspections/InspectionsPage';

export default function Page() {
  return <Suspense><InspectionsPage /></Suspense>;
}
