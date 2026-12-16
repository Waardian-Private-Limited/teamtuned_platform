'use client';

import React from 'react';
import { ChevronRight, Plus, Sparkles } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showError } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import * as api from '../../api/setup.api';
import type { Workflow } from '../../api/setup.api';
import { LibraryStart, useInstallLibrary } from './LibraryButton';
import { WorkflowDrawer } from './WorkflowDrawer';

/** One workflow's stages in a row: "Shuttering › Reinforcement › …", hold points marked. */
function StageLine({ w }: { w: Workflow }) {
  const stages = w.stages.filter((s) => s.status !== 'removed');
  return (
    <span className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-fg-muted">
      {stages.map((s, i) => (
        <React.Fragment key={s.id}>
          {i > 0 && <ChevronRight className="h-3 w-3 shrink-0" />}
          <span className={cx(s.hold_point && 'font-semibold text-fg')} title={s.hold_point || s.wait_ncrs ? [s.hold_point && 'Hold point: later stages wait for its approval', s.wait_ncrs && 'NCRs must be closed first'].filter(Boolean).join('. ') : undefined}>
            {s.name}{s.per === 'pour' ? ' (per pour)' : ''}
          </span>
        </React.Fragment>
      ))}
    </span>
  );
}

/** The workflows of the account with their stages. Sites switch on the ones they use (Site setup › Work & approvals). */
export function WorkflowsTab() {
  const data = useAsync(() => api.workflows(), []);
  const lists = useAsync(() => api.checklists(), []);
  const [editing, setEditing] = React.useState<{ id: number | null } | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const refresh = () => { void data.refetch(); void lists.refetch(); };
  const install = useInstallLibrary(refresh);
  const canSetup = Boolean(data.data?.can.setup);
  const items = data.data?.items || [];
  const workTypes = [...new Set([...items, ...(lists.data?.items || [])].map((x) => x.work_type).filter((w): w is string => Boolean(w)))];
  const have = new Set(items.map((w) => w.library_code).filter(Boolean));
  const missing = (data.data?.library || []).filter((l) => !have.has(l.code)).length;

  function toggle(w: Workflow) {
    const next = w.status === 'active' ? 'inactive' : 'active';
    setConfirm({
      title: next === 'inactive' ? `Stop using ${w.name}?` : `Use ${w.name} again?`,
      body: next === 'inactive' ? 'Inspections already raised stay. No site can raise its stages until it is on again.' : 'Sites that use it can raise its stages again.',
      cta: next === 'inactive' ? 'Stop using' : 'Use again',
      danger: next === 'inactive',
      run: async () => { try { await api.setWorkflowStatus(w.id, next); void data.refetch(); } catch (e) { showError(messageOf(e)); } },
    });
  }

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error} <button type="button" onClick={() => void data.refetch()} className="underline">Retry</button></p>;
  if (data.loading && !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={5} columns={3} /></div>;

  return (
    <div className="flex flex-col gap-3">
      {!items.length ? (
        <LibraryStart title="No workflows yet" canSetup={canSetup} busy={install.busy} onClick={() => void install.run()}
          text="A workflow is the order of checks for one kind of work, like the slab cycle. Start with the usual ones." />
      ) : (
        <>
          {canSetup && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {missing > 0 && <Btn variant="secondary" icon={Sparkles} loading={install.busy} onClick={() => void install.run()}>Add the usual ones you do not have ({missing})</Btn>}
              <Btn icon={Plus} onClick={() => setEditing({ id: null })}>New workflow</Btn>
            </div>
          )}
          <Card title="Workflows" note="sites pick the ones they use in Site setup › Work & approvals">
            <ul className="divide-y divide-line/60">
              {items.map((w) => (
                <li key={w.id} className={cx('flex items-center gap-3 py-2', w.status !== 'active' && 'opacity-60')}>
                  <button type="button" onClick={() => setEditing({ id: w.id })} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 rounded-lg px-2 py-1 text-left hover:bg-bg-subtle">
                    <span className="truncate text-sm font-semibold text-fg">{w.name}{w.work_type ? <span className="font-normal text-fg-muted"> · {w.work_type}</span> : null}{w.status !== 'active' ? <span className="font-normal text-fg-muted"> · Stopped</span> : null}</span>
                    <StageLine w={w} />
                  </button>
                  {canSetup && <Switch label={`${w.name} in use`} checked={w.status === 'active'} onChange={() => toggle(w)} />}
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      <WorkflowDrawer open={Boolean(editing)} id={editing?.id ?? null} canSetup={canSetup} checklists={lists.data?.items || []} workTypes={workTypes}
        onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void data.refetch(); }} />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
