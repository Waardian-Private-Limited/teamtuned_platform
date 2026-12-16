'use client';

import { use } from 'react';
import { StoreGuard } from '@/features/bms/components/store/parts';
import { EntryPage } from '@/features/bms/components/store/EntryPage';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <StoreGuard><EntryPage key={id} id={Number(id)} /></StoreGuard>;
}
