'use client';

import { use } from 'react';
import { ReportPage } from '@/features/bms/components/dpr/ReportPage';
import { DprGuard } from '@/features/bms/components/dpr/parts';

/** No permission gate: an approver asked by an Approval Flow opens it from the inbox; the server decides. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <DprGuard><ReportPage key={id} id={Number(id)} /></DprGuard>;
}
