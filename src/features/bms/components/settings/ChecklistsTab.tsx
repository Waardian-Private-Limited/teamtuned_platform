'use client';

import React from 'react';
import { Plus, Sparkles } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { showError } from '@/lib/toast';
import { ConfirmDialog, type ConfirmState } from '@/components/ui/ConfirmDialog';
import { Switch } from '@/components/ui/Switch';
import { TableSkeleton } from '@/components/ui/TableSkeleton';
import { useAsync } from '@/features/data-collection/hooks/useAsync';
import { Btn, Card } from '@/features/performance/components/ui';
import * as api from '../../api/setup.api';
import type { BmsPart, Checklist } from '../../api/setup.api';
import { PART_LABEL } from '../../constants/inspections.constants';
import { ChecklistDrawer } from './ChecklistDrawer';
import { LibraryStart, useInstallLibrary } from './LibraryButton';

/**
 * The checklists of the account, Quality then Safety, with their number of checks and version. Everyone who opens
 * BMS settings sees them; only BMS_SETUP / BMS_ADMIN / org admins change them.
 */
export function ChecklistsTab() {
  const data = useAsync(() => api.checklists(), []);
  const [editing, setEditing] = React.useState<{ id: number | null } | null>(null);
  const [confirm, setConfirm] = React.useState<ConfirmState | null>(null);
  const install = useInstallLibrary(() => void data.refetch());
  const canSetup = Boolean(data.data?.can.setup);
  const items = data.data?.items || [];
  const workTypes = [...new Set(items.map((c) => c.work_type).filter((w): w is string => Boolean(w)))];
  const have = new Set(items.map((c) => c.library_code).filter(Boolean));
  const missing = (data.data?.library || []).filter((l) => !have.has(l.code)).length;

  function toggle(c: Checklist) {
    const next = c.status === 'active' ? 'inactive' : 'active';
    setConfirm({
      title: next === 'inactive' ? `Stop using ${c.name}?` : `Use ${c.name} again?`,
      body: next === 'inactive' ? 'Inspections already raised keep it. Stages that use it cannot be raised until it is on again.' : 'Stages that use it can be raised again.',
      cta: next === 'inactive' ? 'Stop using' : 'Use again',
      danger: next === 'inactive',
      run: async () => { try { await api.setChecklistStatus(c.id, next); void data.refetch(); } catch (e) { showError(messageOf(e)); } },
    });
  }

  if (data.error) return <p className="text-sm text-[var(--tt-danger)]">{data.error} <button type="button" onClick={() => void data.refetch()} className="underline">Retry</button></p>;
  if (data.loading && !data.data) return <div className="rounded-xl border border-line bg-surface p-2"><TableSkeleton rows={6} columns={3} /></div>;

  return (
    <div className="flex flex-col gap-3">
      {!items.length ? (
        <LibraryStart title="No checklists yet" canSetup={canSetup} busy={install.busy} onClick={() => void install.run()}
          text="Start with the usual checklists used on building sites. You can change every check after." />
      ) : (
        <>
          {canSetup && (
            <div className="flex flex-wrap items-center justify-end gap-2">
              {missing > 0 && <Btn variant="secondary" icon={Sparkles} loading={install.busy} onClick={() => void install.run()}>Add the usual ones you do not have ({missing})</Btn>}
              <Btn icon={Plus} onClick={() => setEditing({ id: null })}>New checklist</Btn>
            </div>
          )}
          {(['quality', 'safety'] as BmsPart[]).map((part) => {
            const list = items.filter((c) => c.part === part);
            if (!list.length) return null;
            return (
              <Card key={part} title={PART_LABEL[part]} note={`${list.length} checklist${list.length === 1 ? '' : 's'}`}>
                <ul className="divide-y divide-line/60">
                  {list.map((c) => (
                    <li key={c.id} className={cx('flex items-center gap-3 py-2', c.status !== 'active' && 'opacity-60')}>
                      <button type="button" onClick={() => setEditing({ id: c.id })} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-lg px-2 text-left hover:bg-bg-subtle">
                        <span className="truncate text-sm font-semibold text-fg">{c.name}</span>
                        <span className="truncate text-[11px] text-fg-muted">
                          {c.items.length} check{c.items.length === 1 ? '' : 's'} · Version {c.version}{c.work_type ? ` · ${c.work_type}` : ''}{c.status !== 'active' ? ' · Stopped' : ''}
                        </span>
                      </button>
                      {canSetup && <Switch label={`${c.name} in use`} checked={c.status === 'active'} onChange={() => toggle(c)} />}
                    </li>
                  ))}
                </ul>
              </Card>
            );
          })}
        </>
      )}
      <ChecklistDrawer open={Boolean(editing)} id={editing?.id ?? null} canSetup={canSetup} workTypes={workTypes} onClose={() => setEditing(null)}
        onSaved={() => { setEditing(null); void data.refetch(); }} />
      <ConfirmDialog state={confirm} onClose={() => setConfirm(null)} />
    </div>
  );
}
