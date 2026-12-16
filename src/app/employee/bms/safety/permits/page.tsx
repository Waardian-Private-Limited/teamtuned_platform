'use client';

import { Suspense } from 'react';
import { PermitsPage } from '@/features/bms/components/safety/PermitsPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { PERMIT_VIEW_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page() {
  return <SafetyGuard perms={PERMIT_VIEW_PERMS}><Suspense><PermitsPage /></Suspense></SafetyGuard>;
}
