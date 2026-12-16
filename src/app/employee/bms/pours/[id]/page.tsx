'use client';

import { use } from 'react';
import { PourPage } from '@/features/bms/components/pours/PourPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PourPage key={id} id={Number(id)} />;
}
