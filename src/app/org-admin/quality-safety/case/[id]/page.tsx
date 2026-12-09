'use client';

import { use } from 'react';
import { CasePage } from '@/features/quality-safety/components/CasePage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <CasePage key={id} id={Number(id)} />;
}
