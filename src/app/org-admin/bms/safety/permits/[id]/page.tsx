'use client';

import { use } from 'react';
import { PermitPage } from '@/features/bms/components/safety/PermitPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';

/** No permission gate: an approver asked by an Approval Flow opens it from the inbox; the server decides. */
export default function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <SafetyGuard><PermitPage key={id} id={Number(id)} /></SafetyGuard>;
}
