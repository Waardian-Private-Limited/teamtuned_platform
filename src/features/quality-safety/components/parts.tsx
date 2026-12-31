'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { Camera, ChevronLeft, ChevronRight, ExternalLink, FileText, ImageIcon, LocateFixed, MapPin, Play, RotateCw, Search, UserRound, Video, X } from 'lucide-react';
import { cx } from '@/theme/tokens';
import { messageOf } from '@/lib/api/errors';
import { Dialog } from '@/components/ui/Dialog';
import { SearchableFilterDropdown } from '@/components/ui/SearchableFilterDropdown';
import * as api from '../api/qs.api';
import { MAX_ASSIGNEES, PRIORITY_LABEL, STATUS_LABEL } from '../constants/qs.constants';
import type { StepPlace } from '../hooks/useStepPlace';
import type { QsFormMedia, QsGeo, QsPerson, QsPhoto, QsPriority, QsStatus, Ref } from '../types/qs.types';
import { clock, isImage, isVideo, shrinkImage, videoLimits, videoSeconds } from '../utils/qs.utils';

// ---------- thumbnail ----------

/** A record's first photo or video as a small tile. */
export function Thumb({ src, type }: { src: string | null; type: string | null }) {
  return (
    <span className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-line bg-bg-subtle">
      {!src ? <ImageIcon className="h-4 w-4 text-fg-subtle" /> : isVideo({ type }) ? (
        <>
          <video src={`${src}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" aria-hidden="true" />
          <span className="absolute inset-0 flex items-center justify-center"><Play className="h-3.5 w-3.5 fill-current text-[var(--tt-on-primary)] drop-shadow" /></span>
        </>
      ) : <img src={src} alt="" className="h-full w-full object-cover" loading="lazy" />}
    </span>
  );
}

// ---------- status ----------

/** Monochrome: open is an outline, waiting for approval is grey, closed is solid ink, cancelled is struck through. */
export function StatusPill({ status }: { status: QsStatus }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[11px] font-semibold',
      status === 'open' && 'border-fg/70 bg-surface text-fg',
      status === 'responded' && 'border-line bg-bg-subtle text-fg',
      status === 'closed' && 'border-fg bg-fg text-[var(--tt-on-primary)]',
      status === 'cancelled' && 'border-line bg-bg-subtle text-fg-muted line-through')}>
      {status === 'responded' && <span className="h-1.5 w-1.5 rounded-full bg-fg-muted" />}
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Red is the one colour: something late. */
export function LateBadge({ overdue, delay }: { overdue: boolean; delay: number }) {
  if (!overdue && delay <= 0) return null;
  return (
    <span className="inline-flex items-center whitespace-nowrap rounded-full border border-[var(--tt-danger)]/30 bg-[var(--tt-danger-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--tt-danger)]">
      {overdue ? `Overdue${delay > 0 ? ` · ${delay}d` : ''}` : `${delay}d late`}
    </span>
  );
}

/** Monochrome by weight: low is quiet, medium plain, high outlined in ink, critical solid ink. */
export function PriorityPill({ priority }: { priority: QsPriority | null | undefined }) {
  if (!priority) return null;
  return (
    <span className={cx('inline-flex items-center whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-semibold',
      priority === 'low' && 'border-line text-fg-muted',
      priority === 'medium' && 'border-line text-fg',
      priority === 'high' && 'border-fg text-fg',
      priority === 'critical' && 'border-fg bg-fg text-[var(--tt-on-primary)]')}>
      {PRIORITY_LABEL[priority] || priority}
    </span>
  );
}

/** Raised by the client: "Client · PMC-NCR-021". Nothing for our own records. */
export function ClientMark({ source, clientRef }: { source: string | null | undefined; clientRef?: string | null }) {
  if (source !== 'client') return null;
  return (
    <span title={clientRef ? `Client's number ${clientRef}` : 'Raised by the client'} className="inline-flex max-w-full items-center gap-1 whitespace-nowrap rounded-full border border-fg/70 px-2 py-0.5 text-[11px] font-semibold text-fg">
      Client{clientRef && <span className="truncate font-medium text-fg-muted">· {clientRef}</span>}
    </span>
  );
}

export const Delay = ({ days }: { days: number }) => (
  <span className={cx('tabular-nums', days > 0 ? 'font-semibold text-[var(--tt-danger)]' : 'text-fg-muted')}>{days > 0 ? days : '0'}</span>
);

// ---------- form fields ----------

export const inputCls = (error?: string | boolean) => cx(
  'h-10 w-full min-w-0 rounded-lg border bg-surface px-3 text-sm text-fg outline-none transition-colors placeholder:text-fg-subtle focus:ring-1 disabled:bg-bg-subtle disabled:opacity-70',
  error ? 'border-[var(--tt-danger)] focus:border-[var(--tt-danger)] focus:ring-[var(--tt-danger)]' : 'border-line focus:border-[var(--tt-primary)] focus:ring-[var(--tt-primary)]',
);
export const areaCls = (error?: string | boolean) => cx(inputCls(error), 'h-auto min-h-[84px] resize-y py-2.5');

/** Label, the control, then the error (red) or a hint (grey) under it. */
export function Field({ label, required, error, hint, children, className }: { label: string; required?: boolean; error?: string; hint?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <div className={cx('min-w-0', className)}>
      <span className="mb-1.5 block text-xs font-semibold text-fg sm:text-[13px]">{label}{required && <span className="text-[var(--tt-danger)]"> *</span>}</span>
      {children}
      {error ? <p role="alert" className="mt-1.5 text-xs font-medium text-[var(--tt-danger)]">{error}</p> : hint ? <p className="mt-1 text-[11px] text-fg-muted">{hint}</p> : null}
    </div>
  );
}

/** A short row of choices (internal / external, severity). Red border round the row when it has an error. */
export function Choice<T extends string>({ options, value, onChange, error, ariaLabel }: { options: { value: T; label: string }[]; value: T | null; onChange: (v: T) => void; error?: string; ariaLabel: string }) {
  return (
    <div role="radiogroup" aria-label={ariaLabel} aria-invalid={Boolean(error)} className={cx('inline-flex flex-wrap gap-1 rounded-lg border p-0.5', error ? 'border-[var(--tt-danger)]' : 'border-line/60 bg-bg-subtle')}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} onClick={() => onChange(o.value)}
          className={cx('h-8 rounded-md px-3 text-xs font-semibold transition-colors sm:text-[13px]', value === o.value ? 'bg-fg text-[var(--tt-on-primary)]' : 'text-fg-muted hover:bg-surface hover:text-fg')}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** A list to pick from that also takes free text (snag work, action required). */
export function ListText({ value, onChange, options, error, placeholder, ariaLabel }: { value: string; onChange: (v: string) => void; options: string[]; error?: string; placeholder?: string; ariaLabel: string }) {
  const id = React.useId();
  return (
    <>
      <input list={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={ariaLabel} aria-invalid={Boolean(error)} className={inputCls(error)} />
      <datalist id={id}>{options.map((o) => <option key={o} value={o} />)}</datalist>
    </>
  );
}

export function MoneyInput({ value, onChange, error, ariaLabel }: { value: number | null; onChange: (v: number | null) => void; error?: string; ariaLabel: string }) {
  return (
    <div className={cx('flex h-10 items-center gap-1.5 rounded-lg border bg-surface px-3 focus-within:ring-1', error ? 'border-[var(--tt-danger)] focus-within:ring-[var(--tt-danger)]' : 'border-line focus-within:border-[var(--tt-primary)] focus-within:ring-[var(--tt-primary)]')}>
      <span className="text-xs font-semibold text-fg-muted">₹</span>
      <input type="number" inputMode="decimal" min={0} step="0.01" value={value ?? ''} aria-label={ariaLabel} aria-invalid={Boolean(error)} placeholder="0"
        onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
        className="w-full min-w-0 border-none bg-transparent text-right text-sm tabular-nums text-fg outline-none focus:ring-0" />
    </div>
  );
}

// ---------- people ----------

/** Searches active employees and picks one. With a site: only its people, or with `anyone` everyone (its people first). */
export function PersonPicker({ value, onChange, siteId, anyone, error, placeholder = 'Search a person', exclude, ariaLabel }: {
  value: Ref | null; onChange: (v: Ref | null) => void; siteId?: number | null; anyone?: boolean; error?: string; placeholder?: string; exclude?: number | null; ariaLabel: string;
}) {
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<QsPerson[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState('');

  React.useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      api.people(q.trim(), siteId, anyone)
        .then((r) => { if (live) { setItems(r.items); setFailed(''); } })
        .catch((e) => { if (live) setFailed(messageOf(e)); })
        .finally(() => { if (live) setLoading(false); });
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [q, open, siteId, anyone]);

  const shown = items.filter((p) => p.id !== exclude);
  return (
    <div className="relative">
      <div className={cx('flex h-10 items-center gap-2 rounded-lg border bg-surface px-3 transition-colors focus-within:ring-1', error ? 'border-[var(--tt-danger)] focus-within:ring-[var(--tt-danger)]' : 'border-line focus-within:border-[var(--tt-primary)] focus-within:ring-[var(--tt-primary)]')}>
        {open ? <Search className="h-3.5 w-3.5 shrink-0 text-fg-subtle" /> : <UserRound className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />}
        <input value={open ? q : value?.name ?? ''} placeholder={value && open ? value.name : placeholder} aria-label={ariaLabel} aria-invalid={Boolean(error)}
          onFocus={() => { setQ(''); setOpen(true); }} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setQ(e.target.value)}
          className="w-full min-w-0 border-none bg-transparent text-sm text-fg outline-none placeholder:text-fg-subtle focus:ring-0" />
        {value && !open && <button type="button" aria-label={`Clear ${ariaLabel}`} onClick={() => onChange(null)} className="rounded p-0.5 text-fg-muted hover:text-fg"><X className="h-3.5 w-3.5" /></button>}
      </div>
      {open && (
        <div className="absolute z-40 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface py-1 shadow-lg">
          {failed && <p className="px-3 py-2 text-xs text-[var(--tt-danger)]">{failed}</p>}
          {!failed && loading && !shown.length && <p className="px-3 py-2 text-xs text-fg-muted">Searching…</p>}
          {!failed && !loading && !shown.length && <p className="px-3 py-2 text-xs text-fg-muted">No one found</p>}
          {shown.map((p) => (
            <button key={p.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange({ id: p.id, name: p.name }); setOpen(false); }}
              className={cx('flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-bg-subtle', value?.id === p.id && 'bg-bg-subtle')}>
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                <span className="block truncate text-[11px] text-fg-muted">{[p.code, p.designation].filter(Boolean).join(' · ') || ' '}</span>
              </span>
              {p.on_site && <span className="shrink-0 rounded-full border border-line px-1.5 py-0.5 text-[10px] font-semibold text-fg-muted">On site</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Picks several people (at most 10), searched among the people working at the site. The first is the lead; any one of
 * them can answer it. Records need at least one.
 */
export function PeoplePicker({ value, onChange, siteId, error, placeholder = 'Search a person', ariaLabel, max = MAX_ASSIGNEES }: {
  value: Ref[]; onChange: (v: Ref[]) => void; siteId?: number | null; error?: string; placeholder?: string; ariaLabel: string; max?: number;
}) {
  const [q, setQ] = React.useState('');
  const [open, setOpen] = React.useState(false);
  const [items, setItems] = React.useState<QsPerson[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [failed, setFailed] = React.useState('');

  React.useEffect(() => {
    if (!open) return undefined;
    let live = true;
    setLoading(true);
    const t = setTimeout(() => {
      api.people(q.trim(), siteId)
        .then((r) => { if (live) { setItems(r.items); setFailed(''); } })
        .catch((e) => { if (live) setFailed(messageOf(e)); })
        .finally(() => { if (live) setLoading(false); });
    }, 200);
    return () => { live = false; clearTimeout(t); };
  }, [q, open, siteId]);

  const full = value.length >= max;
  const shown = items.filter((p) => !value.some((v) => v.id === p.id));
  const add = (p: QsPerson) => { if (!full) onChange([...value, { id: p.id, name: p.name }]); setQ(''); };
  return (
    <div className="relative">
      <div className={cx('flex min-h-10 flex-wrap items-center gap-1.5 rounded-lg border bg-surface px-2 py-1.5 transition-colors focus-within:ring-1', error ? 'border-[var(--tt-danger)] focus-within:ring-[var(--tt-danger)]' : 'border-line focus-within:border-[var(--tt-primary)] focus-within:ring-[var(--tt-primary)]')}>
        {value.map((p, i) => (
          <span key={p.id} className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-bg-subtle py-0.5 pl-2 pr-0.5 text-xs font-medium text-fg">
            <span className="truncate">{p.name}</span>
            {i === 0 && value.length > 1 && <span className="text-[10px] font-semibold text-fg-muted">Lead</span>}
            <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(value.filter((x) => x.id !== p.id))} className="rounded-full p-0.5 text-fg-muted hover:text-fg"><X className="h-3 w-3" /></button>
          </span>
        ))}
        {!full && (
          <span className="flex min-w-[8rem] flex-1 items-center gap-1.5 px-1">
            {open ? <Search className="h-3.5 w-3.5 shrink-0 text-fg-subtle" /> : <UserRound className="h-3.5 w-3.5 shrink-0 text-fg-subtle" />}
            <input value={q} placeholder={value.length ? 'Add another' : placeholder} aria-label={ariaLabel} aria-invalid={Boolean(error)}
              onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setQ(e.target.value)}
              className="h-7 w-full min-w-0 border-none bg-transparent p-0 text-sm text-fg outline-none placeholder:text-fg-subtle focus:ring-0" />
          </span>
        )}
      </div>
      {open && !full && (
        <div className="absolute z-40 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface py-1 shadow-lg">
          {failed && <p className="px-3 py-2 text-xs text-[var(--tt-danger)]">{failed}</p>}
          {!failed && loading && !shown.length && <p className="px-3 py-2 text-xs text-fg-muted">Searching…</p>}
          {!failed && !loading && !shown.length && <p className="px-3 py-2 text-xs text-fg-muted">{siteId ? 'No one at this site matches' : 'No one found'}</p>}
          {shown.map((p) => (
            <button key={p.id} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => add(p)}
              className="flex w-full items-center justify-between gap-2 px-3 py-1.5 text-left hover:bg-bg-subtle">
              <span className="min-w-0">
                <span className="block truncate text-sm font-medium text-fg">{p.name}</span>
                <span className="block truncate text-[11px] text-fg-muted">{[p.code, p.designation].filter(Boolean).join(' · ') || ' '}</span>
              </span>
            </button>
          ))}
        </div>
      )}
      {full && <p className="mt-1 text-[11px] text-fg-muted">At most {max} people.</p>}
    </div>
  );
}

// ---------- photos and videos ----------

/** A video tile: first frame, a play mark and its length. */
function VideoTile({ p }: { p: QsPhoto }) {
  return (
    <span className="relative block h-full w-full bg-fg">
      {p.url && <video src={`${p.url}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover opacity-90" aria-hidden="true" />}
      <span className="absolute inset-0 flex items-center justify-center"><span className="rounded-full bg-fg/70 p-1.5 text-[var(--tt-on-primary)]"><Play className="h-3.5 w-3.5 fill-current" /></span></span>
      {p.seconds ? <span className="absolute bottom-1 right-1 rounded bg-fg/80 px-1 text-[10px] font-semibold tabular-nums text-[var(--tt-on-primary)]">{clock(p.seconds)}</span> : null}
    </span>
  );
}

function FileTile({ p }: { p: QsPhoto }) {
  return <span className="flex h-full flex-col items-center justify-center gap-1 p-1 text-center"><FileText className="h-5 w-5 text-fg-muted" /><span className="line-clamp-2 text-[10px] text-fg-muted">{p.name}</span></span>;
}

/** Plays one video with the browser's controls. */
export function VideoViewer({ video, onClose }: { video: QsPhoto | null; onClose: () => void }) {
  return (
    <Dialog open={Boolean(video)} onClose={onClose} title={video?.name || 'Video'} maxWidthClassName="max-w-3xl">
      {video?.url && <video key={video.key} src={video.url} controls autoPlay playsInline className="max-h-[70vh] w-full rounded-lg bg-fg" />}
    </Dialog>
  );
}

const IMAGE_ACCEPT = 'image/jpeg,image/png,application/pdf';
const VIDEO_ACCEPT = 'video/mp4,video/quicktime,.mp4,.mov';
const looksVideo = (f: File) => f.type.startsWith('video/') || /\.(mp4|mov)$/i.test(f.name);

/**
 * Uploads photos (and videos, when `media.video`) as they are picked and shows them. `url` holds a local preview until
 * saved. `media` carries the kind's rules: videos allowed, camera only (phones open the camera, as Data Collection photo
 * fields do), the most files, and the video limits, checked here before upload for a friendly message.
 */
export function PhotoPicker({ value, onChange, error, max = 10, media, label = 'Add photo', ariaLabel, upload = api.upload, accept }: {
  value: QsPhoto[]; onChange: (v: QsPhoto[]) => void; error?: string; max?: number; media?: QsFormMedia | null; label?: string; ariaLabel: string;
  /** Where files go (default: Quality & Safety attachments). */
  upload?: (file: File) => Promise<QsPhoto>;
  /** File types offered (default: photos and PDF). */
  accept?: string;
}) {
  const photoInput = React.useRef<HTMLInputElement>(null);
  const videoInput = React.useRef<HTMLInputElement>(null);
  const [busy, setBusy] = React.useState(0);
  const [failed, setFailed] = React.useState('');
  const [playing, setPlaying] = React.useState<QsPhoto | null>(null);
  const latest = React.useRef(value);
  latest.current = value;
  const limit = Math.min(max, media?.max_files ?? max);
  const video = Boolean(media?.video);
  const camera = Boolean(media?.camera_only);
  const lim = videoLimits(media);

  const add = async (files: FileList | null) => {
    if (!files?.length) return;
    setFailed('');
    const room = Math.max(0, limit - latest.current.length);
    const picked = Array.from(files);
    if (picked.length > room) setFailed(`At most ${limit} files: ${room ? `only the first ${room} were added` : 'remove one first'}.`);
    const list = picked.slice(0, room);
    setBusy(list.length);
    for (const f of list) {
      try {
        let seconds: number | null = null;
        if (looksVideo(f)) {
          if (!video) throw new Error('Videos are not allowed here. Add photos');
          if (f.size > lim.mb * 1024 * 1024) throw new Error(`${f.name} is over ${lim.mb} MB`);
          seconds = await videoSeconds(f);
          if (seconds !== null && seconds > lim.seconds + 0.5) throw new Error(`${f.name} is ${Math.round(seconds)} seconds long. Keep a video to ${lim.seconds} seconds or less`);
        }
        const small = looksVideo(f) ? f : await shrinkImage(f);
        const out = await upload(small);
        const preview = small.type.startsWith('image/') || isVideo(out) ? URL.createObjectURL(small) : null;
        const item: QsPhoto = { ...out, seconds: out.seconds ?? (seconds !== null ? Math.round(seconds) : null), url: preview };
        latest.current = [...latest.current, item];
        onChange(latest.current);
      } catch (e) {
        setFailed(messageOf(e));
      } finally { setBusy((n) => n - 1); }
    }
    if (photoInput.current) photoInput.current.value = '';
    if (videoInput.current) videoInput.current.value = '';
  };

  const room = value.length + busy < limit;
  const addBtn = cx('flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-[11px] font-semibold transition-colors hover:bg-bg-subtle', error ? 'border-[var(--tt-danger)] text-[var(--tt-danger)]' : 'border-line-strong text-fg-muted');
  const capture = camera ? { capture: 'environment' as const } : {};
  return (
    <div>
      <div className={cx('flex flex-wrap gap-2 rounded-lg', error && 'outline outline-1 outline-offset-4 outline-[var(--tt-danger)]')}>
        {value.map((p, i) => (
          <div key={p.key} className="relative h-20 w-20 overflow-hidden rounded-lg border border-line bg-bg-subtle">
            {isVideo(p) ? (
              <button type="button" aria-label={`Play ${p.name}`} onClick={() => setPlaying(p)} className="block h-full w-full"><VideoTile p={p} /></button>
            ) : p.url && isImage(p) ? <img src={p.url} alt={p.name} className="h-full w-full object-cover" /> : <FileTile p={p} />}
            <button type="button" aria-label={`Remove ${p.name}`} onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-full bg-fg/80 p-0.5 text-[var(--tt-on-primary)] hover:bg-fg"><X className="h-3 w-3" /></button>
          </div>
        ))}
        {Array.from({ length: Math.max(0, busy) }).map((_, i) => <div key={`b${i}`} className="h-20 w-20 animate-pulse rounded-lg bg-bg-subtle" />)}
        {room && (
          <button type="button" onClick={() => photoInput.current?.click()} aria-label={ariaLabel} className={addBtn}>
            <Camera className="h-5 w-5" />{label}
          </button>
        )}
        {room && video && (
          <button type="button" onClick={() => videoInput.current?.click()} aria-label={`${ariaLabel}: video`} className={addBtn}>
            <Video className="h-5 w-5" />{camera ? 'Record video' : 'Add video'}
          </button>
        )}
      </div>
      <input ref={photoInput} type="file" accept={camera ? 'image/*' : accept || IMAGE_ACCEPT} multiple={!camera} hidden {...capture} onChange={(e) => void add(e.target.files)} />
      {video && <input ref={videoInput} type="file" accept={camera ? 'video/*' : VIDEO_ACCEPT} multiple={!camera} hidden {...capture} onChange={(e) => void add(e.target.files)} />}
      {failed && <p className="mt-1.5 text-xs font-medium text-[var(--tt-danger)]">{failed}</p>}
      <VideoViewer video={playing} onClose={() => setPlaying(null)} />
    </div>
  );
}

/**
 * Opens saved photos and videos one at a time, full size, with previous / next (arrow keys too). A PDF opens in a new
 * tab from here. Rendered on the page body, so it also works from inside a dialog or drawer.
 */
export function MediaViewer({ items, index, onIndex, onClose }: { items: QsPhoto[]; index: number | null; onIndex: (i: number) => void; onClose: () => void }) {
  const p = index === null ? null : items[index] ?? null;
  const many = items.length > 1;
  React.useEffect(() => {
    if (index === null || !many) return undefined;
    const k = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') onIndex((index + 1) % items.length);
      if (e.key === 'ArrowLeft') onIndex((index - 1 + items.length) % items.length);
    };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [index, many, items.length, onIndex]);
  const nav = 'absolute top-1/2 -translate-y-1/2 rounded-full bg-fg/70 p-2 text-[var(--tt-on-primary)] hover:bg-fg';
  if (!p || typeof document === 'undefined') return null;
  return createPortal(
    <Dialog open={Boolean(p)} onClose={onClose} maxWidthClassName="max-w-4xl"
      title={p ? <span className="flex min-w-0 items-center gap-2 text-sm font-semibold text-fg"><span className="truncate">{p.name}</span>{many && <span className="shrink-0 text-xs font-normal text-fg-muted">{(index ?? 0) + 1} of {items.length}</span>}</span> : ''}>
      {p && (
        <div className="relative flex min-h-[12rem] items-center justify-center rounded-lg bg-fg">
          {isVideo(p) ? (p.url && <video key={p.key} src={p.url} controls autoPlay playsInline className="max-h-[70vh] w-full rounded-lg" />)
            : p.url && isImage(p) ? <img src={p.url} alt={p.name} className="max-h-[70vh] w-auto max-w-full rounded-lg object-contain" />
              : (
                <a href={p.url || undefined} target="_blank" rel="noreferrer" className="flex flex-col items-center gap-2 p-8 text-sm font-semibold text-[var(--tt-on-primary)] underline">
                  <FileText className="h-8 w-8" />Open {p.name}
                </a>
              )}
          {many && (
            <>
              <button type="button" aria-label="Previous" onClick={() => onIndex(((index ?? 0) - 1 + items.length) % items.length)} className={cx(nav, 'left-2')}><ChevronLeft className="h-4 w-4" /></button>
              <button type="button" aria-label="Next" onClick={() => onIndex(((index ?? 0) + 1) % items.length)} className={cx(nav, 'right-2')}><ChevronRight className="h-4 w-4" /></button>
            </>
          )}
          {p.url && !isVideo(p) && isImage(p) && (
            <a href={p.url} target="_blank" rel="noreferrer" aria-label="Open full size in a new tab" className="absolute bottom-2 right-2 rounded-full bg-fg/70 p-1.5 text-[var(--tt-on-primary)] hover:bg-fg"><ExternalLink className="h-3.5 w-3.5" /></a>
          )}
        </div>
      )}
    </Dialog>,
    document.body,
  );
}

/** Saved photos and videos as thumbnails; each opens the viewer (previous / next through the set). */
export function PhotoGrid({ photos, empty = 'No photos', size = 'md' }: { photos: QsPhoto[]; empty?: string; size?: 'xs' | 'sm' | 'md' }) {
  const [open, setOpen] = React.useState<number | null>(null);
  if (!photos.length) return <p className="text-xs text-fg-muted">{empty}</p>;
  const box = size === 'xs' ? 'h-12 w-12' : size === 'sm' ? 'h-16 w-16' : 'h-24 w-24 sm:h-28 sm:w-28';
  return (
    <div className="flex flex-wrap gap-2">
      {photos.map((p, i) => (
        <button key={p.key} type="button" onClick={() => setOpen(i)} title={p.name} aria-label={`${isVideo(p) ? 'Play' : 'Open'} ${p.name}`} disabled={!p.url}
          className={cx('block overflow-hidden rounded-lg border border-line bg-bg-subtle transition-opacity hover:opacity-90', box)}>
          {isVideo(p) ? <VideoTile p={p} /> : p.url && isImage(p) ? <img src={p.url} alt={p.name} loading="lazy" className="h-full w-full object-cover" /> : <FileTile p={p} />}
        </button>
      ))}
      <MediaViewer items={photos} index={open} onIndex={setOpen} onClose={() => setOpen(null)} />
    </div>
  );
}

// ---------- place ----------

/** "https://maps.google.com/?q=lat,lng" */
export const mapsUrl = (g: QsGeo) => `https://maps.google.com/?q=${g.lat},${g.lng}`;
export const accuracyText = (g: QsGeo) => (g.accuracy !== null && g.accuracy !== undefined ? `±${Math.round(g.accuracy)} m` : 'on map');

/** Where a step was done: a small chip that opens the map. */
export function GeoChip({ geo }: { geo: QsGeo | null | undefined }) {
  if (!geo) return null;
  return (
    <a href={mapsUrl(geo)} target="_blank" rel="noreferrer" title={`${geo.lat.toFixed(6)}, ${geo.lng.toFixed(6)}`}
      className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-line bg-surface px-2 py-0.5 text-[10px] font-semibold text-fg-muted transition-colors hover:border-fg hover:text-fg">
      <MapPin className="h-3 w-3" />{accuracyText(geo)}
    </a>
  );
}

/**
 * The location row of a step form. Required (the kind's form): a field with a red border and the reason until the device
 * gives a place, plus the server's `geo` error ("You are outside the site…"). Recorded only: one quiet line.
 */
export function PlaceRow({ place, error }: { place: StepPlace; error?: string }) {
  const { state, geo, required } = place;
  const msg = error || (required && state === 'failed' ? place.error : '');
  const retry = state !== 'locating' && (
    <button type="button" onClick={place.retry} className="inline-flex items-center gap-1 text-[11px] font-semibold text-fg underline-offset-2 hover:underline"><RotateCw className="h-3 w-3" />Retry</button>
  );
  if (!required) {
    return (
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-fg-muted">
        <MapPin className="h-3 w-3" />
        {state === 'locating' && <span>Getting your location…</span>}
        {state === 'ready' && geo && <span>Location saved with this step · <a href={mapsUrl(geo)} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{accuracyText(geo)}</a></span>}
        {(state === 'failed' || state === 'off') && <span>Saved without location{place.error ? `: ${place.error.charAt(0).toLowerCase()}${place.error.slice(1)}` : ''}</span>}
        {state === 'failed' && retry}
        {error && <span role="alert" className="w-full font-medium text-[var(--tt-danger)]">{error}</span>}
      </div>
    );
  }
  return (
    <Field label="Location" required error={msg} hint={!msg ? 'Needed for this record: you must be on site.' : undefined}>
      <div aria-invalid={Boolean(msg)} className={cx('flex min-h-10 items-center justify-between gap-2 rounded-lg border bg-surface px-3 py-2', msg ? 'border-[var(--tt-danger)]' : 'border-line')}>
        <span className="flex min-w-0 items-center gap-2 text-sm text-fg">
          {state === 'locating' ? <span className="h-3.5 w-3.5 shrink-0 animate-spin rounded-full border-2 border-fg-muted border-t-transparent" /> : <LocateFixed className={cx('h-3.5 w-3.5 shrink-0', state === 'ready' ? 'text-fg' : 'text-fg-subtle')} />}
          {state === 'locating' && <span className="text-fg-muted">Getting your location…</span>}
          {state === 'ready' && geo && <span className="truncate">Location on · <a href={mapsUrl(geo)} target="_blank" rel="noreferrer" className="underline-offset-2 hover:underline">{accuracyText(geo)}</a></span>}
          {(state === 'failed' || state === 'off') && <span className="text-fg-muted">No location yet</span>}
        </span>
        {(state === 'failed' || Boolean(error)) && retry}
      </div>
    </Field>
  );
}

// ---------- filters ----------

/** SearchableFilterDropdown for text values (it takes numbers): options are matched by position. */
export function TextFilter({ label, allLabel, value, options, onChange }: { label: string; allLabel?: string; value: string | null; options: { value: string; label: string }[]; onChange: (v: string | null) => void }) {
  const i = options.findIndex((o) => o.value === value);
  return (
    <SearchableFilterDropdown label={label} allLabel={allLabel} value={i >= 0 ? i + 1 : null}
      options={options.map((o, j) => ({ value: j + 1, label: o.label }))} onChange={(v) => onChange(v ? options[v - 1]?.value ?? null : null)} />
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fg-muted">{children}</h3>
      {right}
    </div>
  );
}
