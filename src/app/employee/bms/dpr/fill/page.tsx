'use client';

import { Suspense } from 'react';
import { FillPage } from '@/features/bms/components/dpr/FillPage';
import { DprGuard } from '@/features/bms/components/dpr/parts';
import { DPR_FILL_PERMS } from '@/features/bms/constants/dpr.constants';

export default function Page() {
  return <DprGuard perms={DPR_FILL_PERMS}><Suspense><FillPage /></Suspense></DprGuard>;
}
