'use client';

import { Suspense } from 'react';
import { DocumentsPage } from '@/features/bms/components/documents/DocumentsPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { DOC_VIEW_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page() {
  return <SafetyGuard perms={DOC_VIEW_PERMS}><Suspense><DocumentsPage /></Suspense></SafetyGuard>;
}
