'use client';

import { Suspense } from 'react';
import { TalksPage } from '@/features/bms/components/safety/TalksPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { PERMIT_VIEW_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page() {
  return <SafetyGuard perms={PERMIT_VIEW_PERMS}><Suspense><TalksPage /></Suspense></SafetyGuard>;
}
