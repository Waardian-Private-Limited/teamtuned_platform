'use client';

import { Suspense } from 'react';
import { ScorecardsPage } from '@/features/bms/components/insights/ScorecardsPage';

export default function Page() {
  return <Suspense><ScorecardsPage /></Suspense>;
}
