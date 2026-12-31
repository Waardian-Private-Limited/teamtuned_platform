'use client';

import React from 'react';
import { Save } from 'lucide-react';
import { messageOf } from '@/lib/api/errors';
import { showSuccess } from '@/lib/toast';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Switch } from '@/components/ui/Switch';
import { Btn, Card } from '@/features/performance/components/ui';
import { saveLeaderboardSettings } from '../api/leaderboard.api';
import { PARTS } from '../constants/qs.constants';
import type { LbSettings, LbSettingsAnswer } from '../types/leaderboard.types';
import type { QsPart } from '../types/qs.types';
import { inputCls } from './parts';

const badTarget = (v: string) => { const n = Number(v); return !Number.isInteger(n) || n < 1 || n > 500; };

function Line({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line p-3">
      <div className="min-w-0"><p className="text-xs font-semibold text-fg sm:text-[13px]">{label}</p><p className="text-[11px] text-fg-muted">{hint}</p></div>
      {children}
    </div>
  );
}

/** BMS settings › Leaderboard: on or off, who sees it, and how many issues a site should raise in a week. */
export function LeaderboardTab({ saved, onSaved }: { saved: LbSettings; onSaved: (a: LbSettingsAnswer) => void }) {
  const [d, setD] = React.useState(saved);
  const [targets, setTargets] = React.useState({ quality: String(saved.targets.quality), safety: String(saved.targets.safety) });
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const bad = badTarget(targets.quality) || badTarget(targets.safety);

  async function save() {
    setBusy(true);
    setError('');
    try {
      onSaved(await saveLeaderboardSettings({ ...d, targets: { quality: Number(targets.quality), safety: Number(targets.safety) } }));
      showSuccess('Leaderboard saved');
    } catch (e) { setError(messageOf(e)); } finally { setBusy(false); }
  }

  return (
    <Card title="Leaderboard" note="top raisers, top completers and best sites">
      <div className="space-y-3">
        <Line label="Show the leaderboard" hint="A trophy shows in the app's BMS tab and on the Quality and Safety pages.">
          <Switch checked={d.enabled} onChange={(enabled) => setD({ ...d, enabled })} label="Show the leaderboard" />
        </Line>
        {d.enabled && (
          <>
            <Line label="Who can see it" hint="Managers: those who see every Quality or Safety record.">
              <SegmentedControl<LbSettings['visible_to']> fitText value={d.visible_to} onChange={(visible_to) => setD({ ...d, visible_to })} options={[{ value: 'everyone', label: 'Everyone in BMS' }, { value: 'managers', label: 'Managers only' }]} />
            </Line>
            <Line label="Compare all sites" hint="Off: each person sees only their own site, and sites are not ranked.">
              <Switch checked={d.all_sites} onChange={(all_sites) => setD({ ...d, all_sites })} label="Compare all sites" />
            </Line>
            {(['quality', 'safety'] as QsPart[]).map((p) => (
              <Line key={p} label={`${PARTS[p].title}: issues a site should raise in a week`} hint="A site that raises less than half of this is not ranked, so hiding problems never wins.">
                <input inputMode="numeric" aria-label={`${PARTS[p].title} weekly target`} aria-invalid={badTarget(targets[p])} value={targets[p]} onChange={(e) => setTargets({ ...targets, [p]: e.target.value })}
                  className={inputCls(badTarget(targets[p]))} style={{ width: 88 }} />
              </Line>
            ))}
            {bad && <p className="text-xs font-medium text-[var(--tt-danger)]">Enter a whole number from 1 to 500</p>}
          </>
        )}
        {error && <p className="text-xs font-medium text-[var(--tt-danger)]">{error}</p>}
        <div className="flex justify-end"><Btn icon={Save} onClick={save} disabled={busy || bad}>{busy ? 'Saving…' : 'Save'}</Btn></div>
      </div>
    </Card>
  );
}
