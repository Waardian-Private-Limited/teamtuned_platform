'use client';

import { Suspense } from 'react';
import { HindrancesPage } from '@/features/bms/components/dpr/HindrancesPage';
import { DprGuard } from '@/features/bms/components/dpr/parts';
import { DPR_VIEW_PERMS } from '@/features/bms/constants/dpr.constants';

export default function Page() {
  return <DprGuard perms={DPR_VIEW_PERMS}><Suspense><HindrancesPage /></Suspense></DprGuard>;
}
