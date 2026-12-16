'use client';

import { Suspense } from 'react';
import { CalendarPage } from '@/features/bms/components/dpr/CalendarPage';
import { DprGuard } from '@/features/bms/components/dpr/parts';
import { DPR_VIEW_PERMS } from '@/features/bms/constants/dpr.constants';

/** The new daily report (BMS phase 9): the month calendar of a site. The old DPR lives under /dpr. */
export default function Page() {
  return <DprGuard perms={DPR_VIEW_PERMS}><Suspense><CalendarPage /></Suspense></DprGuard>;
}
