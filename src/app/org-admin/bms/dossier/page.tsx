'use client';

import { Suspense } from 'react';
import { DossierPage } from '@/features/bms/components/dossier/DossierPage';
import { SafetyGuard } from '@/features/bms/components/safety/parts';
import { DOSSIER_PERMS } from '@/features/bms/constants/safety.constants';

export default function Page() {
  return <SafetyGuard perms={DOSSIER_PERMS}><Suspense><DossierPage /></Suspense></SafetyGuard>;
}
