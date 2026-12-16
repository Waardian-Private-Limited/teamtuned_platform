'use client';

import { Suspense } from 'react';
import { RegisterPage } from '@/features/quality-safety/components/RegisterPage';

export default function Page() {
  return <Suspense><RegisterPage kind="incident" /></Suspense>;
}
