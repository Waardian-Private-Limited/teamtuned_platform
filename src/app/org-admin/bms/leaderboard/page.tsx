'use client';

import { Suspense } from 'react';
import { LeaderboardPage } from '@/features/quality-safety/components/LeaderboardPage';

/** The server says who may see it (BMS settings › Leaderboard). */
export default function Page() {
  return <Suspense><LeaderboardPage /></Suspense>;
}
