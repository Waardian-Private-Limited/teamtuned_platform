'use client';

import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { formatDateTime } from '@/lib/datetime';
import { EmptyState } from '@/components/ui/EmptyState';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { PhotoGrid } from '@/features/quality-safety/components/parts';
import { useQsBase } from '@/features/quality-safety/hooks/useQsBase';
import { date } from '@/features/quality-safety/utils/qs.utils';
import * as api from '../../api/safety.api';
import { Box, Fact } from '../pours/parts';

/** One toolbox talk: topic, date, who held it, the people who attended and its photos. */
export function TalkPage({ id }: { id: number }) {
  const base = useQsBase();
  const { data: t, loading, error } = useAsync(() => api.talk(id), [id]);

  if (loading && !t) return <div className="space-y-3"><div className="h-28 animate-pulse rounded-xl bg-bg-subtle" /><div className="h-64 animate-pulse rounded-xl bg-bg-subtle" /></div>;
  if (error || !t) {
    return (
      <div className="rounded-xl border border-line bg-surface">
        <EmptyState illustration={{ src: '/vectors/review.svg', width: 200, height: 140, alt: '' }} title="Toolbox talk not available" description={error || 'It may have been removed, or it is not one you can see.'} />
      </div>
    );
  }

  const staff = t.attendees.filter((a) => a.employee_id);
  const workers = t.attendees.filter((a) => a.labourer_id);
  const total = t.attendees_count + t.others_count;

  return (
    <div className="flex flex-col gap-3 pb-6">
      <header className="flex items-start gap-2 rounded-xl border border-line bg-surface p-3 sm:p-4">
        <Link href={`${base}/safety/toolbox-talks`} aria-label="Back to toolbox talks" className="mt-0.5 rounded-lg p-1.5 text-fg-muted hover:bg-bg-subtle hover:text-fg"><ArrowLeft className="h-4 w-4" /></Link>
        <div className="min-w-0 space-y-1">
          <h1 className="text-base font-bold tracking-tight text-fg sm:text-lg">{t.number}</h1>
          <p className="text-sm font-semibold text-fg">{t.topic}</p>
          <p className="text-xs text-fg sm:text-[13px]"><span className="font-semibold">{date(t.talk_date)}</span><span className="text-fg-muted"> · {t.site.name} · {t.place}</span></p>
          <p className="text-lg font-extrabold tabular-nums text-fg">{total} {total === 1 ? 'person' : 'people'}</p>
        </div>
      </header>

      <div className="grid gap-3 lg:grid-cols-3">
        <div className="min-w-0 space-y-3 lg:col-span-2">
          <Box title="Details">
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-3">
              <Fact label="Held by">{t.conducted_by.name || '—'}</Fact>
              <Fact label="Contractor">{t.party?.name || '—'}</Fact>
              <Fact label="Listed">{t.attendees_count}</Fact>
              <Fact label="Others">{t.others_count}</Fact>
              {t.created_at && <Fact label="Recorded">{formatDateTime(t.created_at)}</Fact>}
              {t.note && <div className="col-span-2 sm:col-span-3"><Fact label="Note"><span className="whitespace-pre-wrap">{t.note}</span></Fact></div>}
            </dl>
          </Box>
          <Box title={t.photos.length ? `Photos · ${t.photos.length}` : 'Photos'}>
            <PhotoGrid photos={t.photos} />
          </Box>
        </div>
        <div className="min-w-0 space-y-3">
          <Box title={`Site team · ${staff.length}`}>
            {staff.length ? <ul className="space-y-1 text-sm text-fg">{staff.map((a) => <li key={`e${a.employee_id}`}>{a.name}</li>)}</ul> : <p className="text-xs text-fg-muted">No one listed.</p>}
          </Box>
          <Box title={`Workers · ${workers.length}`}>
            {workers.length ? <ul className="max-h-96 space-y-1 overflow-y-auto text-sm text-fg">{workers.map((a) => <li key={`l${a.labourer_id}`}>{a.name}</li>)}</ul> : <p className="text-xs text-fg-muted">No workers listed.</p>}
          </Box>
        </div>
      </div>
    </div>
  );
}
