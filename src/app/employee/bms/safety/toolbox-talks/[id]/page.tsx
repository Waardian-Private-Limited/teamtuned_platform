'use client';

import { use } from 'react';
import { TalkPage } from '@/features/bms/components/safety/TalkPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { PERMIT_VIEW_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SafetyGuard perms={PERMIT_VIEW_PERMS}><TalkPage key={id} id={Number(id)} /></SafetyGuard>;
}
