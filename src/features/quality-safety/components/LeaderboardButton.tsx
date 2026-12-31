'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Trophy } from 'lucide-react';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn } from '@/features/performance/components/ui';
import { leaderboardSettings } from '../api/leaderboard.api';
import { useQsBase } from '../hooks/useQsBase';
import type { QsPart } from '../types/qs.types';

/** Opens the leaderboard, on this part when the page has one. Shows nothing while it is switched off, or not for this person. */
export function LeaderboardButton({ part }: { part?: QsPart }) {
  const router = useRouter();
  const base = useQsBase();
  const { data } = useAsync(leaderboardSettings, []);
  if (!data?.parts.length || (part && !data.parts.includes(part))) return null;
  return <Btn variant="secondary" icon={Trophy} onClick={() => router.push(`${base}/leaderboard${part ? `?part=${part}` : ''}`)}>Leaderboard</Btn>;
}
