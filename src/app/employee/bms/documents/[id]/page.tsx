'use client';

import { use } from 'react';
import { DocumentPage } from '@/features/bms/components/documents/DocumentPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { DOC_VIEW_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SafetyGuard perms={DOC_VIEW_PERMS}><DocumentPage key={id} id={Number(id)} /></SafetyGuard>;
}
