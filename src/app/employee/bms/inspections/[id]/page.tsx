'use client';

import { use } from 'react';
import { InspectionPage } from '@/features/bms/components/inspections/InspectionPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <InspectionPage key={id} id={Number(id)} />;
}
