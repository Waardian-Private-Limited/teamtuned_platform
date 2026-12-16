'use client';

import { Suspense } from 'react';
import { TargetsPage } from '@/features/bms/components/dpr/TargetsPage';
import { DprGuard } from '@/features/bms/components/dpr/parts';
import { DPR_VIEW_PERMS } from '@/features/bms/constants/dpr.constants';

export default function Page() {
  return <DprGuard perms={DPR_VIEW_PERMS}><Suspense><TargetsPage /></Suspense></DprGuard>;
}
