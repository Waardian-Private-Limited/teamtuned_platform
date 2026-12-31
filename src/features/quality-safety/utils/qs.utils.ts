import { fieldErrorsOf } from '@/lib/api/errors';
import { formatDate } from '@/lib/datetime';
import type { QsApproval, QsCase, QsFieldKey, QsForm, QsFormMedia, QsPhoto, QsProgress, QsSite, QsSites, QsPriority } from '../types/qs.types';

/** A refused form: fields named by the server (top level or under `details`), else one plain message. */
export const formErrors = fieldErrorsOf;

/** True when a level after the current one still has to approve, so approving now does not close the record. */
export function hasLaterLevel(approval: QsApproval | null | undefined): boolean {
  const steps = approval?.steps || [];
  const at = steps.findIndex((s) => s.state === 'current');
  return at >= 0 && steps.slice(at + 1).some((s) => s.state !== 'skipped' && s.state !== 'approved');
}

/** Where a record stands, in a few words: "Fixing", "Sent back ×2", "Checking 1/2 · Site engineer", "Closed". */
export function progressText(p: QsProgress | null | undefined): string | null {
  if (!p) return null;
  if (p.step === 'fix') return p.sent_back > 0 ? `Sent back ×${p.sent_back}` : 'Fixing';
  if (p.step === 'check') return `Checking ${p.level ?? 1}/${p.levels ?? 1}${p.level_name ? ` · ${p.level_name}` : ''}`;
  return p.step === 'done' ? 'Closed' : 'Cancelled';
}

/** What the server keeps of a photo: no preview links. */
export const toPhotos = (list: QsPhoto[]): QsPhoto[] => list.map(({ key, name, size, type, seconds }) => ({ key, name, size: size ?? null, type: type ?? null, ...(seconds ? { seconds } : {}) }));

/** The field's name from the kind's form (the server fills it); until the form has loaded, the key in words. */
export const fieldLabel = (form: QsForm | null | undefined, k: QsFieldKey) => form?.fields[k]?.label || (k.charAt(0).toUpperCase() + k.slice(1)).replace(/_/g, ' ');
/** A field is shown when the form has it on, or (on a saved record) when the record still has a value from before. */
export const fieldOn = (form: QsForm | null | undefined, k: QsFieldKey, value?: unknown) =>
  Boolean(form?.fields[k]?.on) || (value !== undefined && value !== null && value !== '');

/** Limits of one video, from the kind's form (videos are only taken when a form allows them). */
export const videoLimits = (m: QsFormMedia | null | undefined) => ({ seconds: m?.video_seconds ?? 0, mb: m?.video_mb ?? 0 });

/** What a media picker takes, for its hint: "Photos or videos (up to 30 s), at most 10. Camera only." */
export function mediaHint(m: QsFormMedia | null | undefined, max?: number): string {
  if (!m) return '';
  const n = Math.min(max ?? m.max_files, m.max_files);
  const what = m.video ? `Photos or videos (each video up to ${videoLimits(m).seconds} s)` : 'Photos';
  return `${what}, at most ${n}.${m.camera_only ? ' Camera only: phones open the camera, not the gallery.' : ''}`;
}

/** Client checks of a media list against the kind's rules (the server checks again). `fresh`: the items added now. */
export function mediaError(list: QsPhoto[], m: QsFormMedia | null | undefined, required: boolean, what: string, fresh: QsPhoto[] = list): string | undefined {
  if (!m) return undefined;
  if (list.length > m.max_files) return `Add at most ${m.max_files}`;
  if (!m.video && fresh.some(isVideo)) return 'Videos are not allowed here. Add photos';
  if (required && !list.length) return `Add ${m.video ? 'a photo or video' : 'a photo'} ${what}`;
  return undefined;
}

const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const money = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `₹${inr.format(Number(v))}`);
export const num = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-IN', { maximumFractionDigits: digits }));
export const shortDate = (d: string | null | undefined) => formatDate(d, 'short');
export const date = (d: string | null | undefined) => formatDate(d, 'medium');

/** "Tower A · Slab 4 · Pour 2", or the free text when the site has no layout. */
export function locationLabel(loc: QsCase['location'] & { name?: string | null }, names?: Record<string, string>): string {
  const tower = loc.location_id ? loc.name || names?.[loc.location_id] || '' : '';
  const parts = [tower, loc.level, loc.zone].filter(Boolean);
  const text = loc.text?.trim();
  if (parts.length && text) return `${parts.join(' · ')} · ${text}`;
  return parts.join(' · ') || text || '—';
}

export const isVideo = (p: Pick<QsPhoto, 'type'>) => typeof p.type === 'string' && p.type.startsWith('video/');
export const isImage = (p: QsPhoto) => !isVideo(p) && (!p.type || p.type.startsWith('image/'));
/** "0:07" */
export const clock = (s: number | null | undefined) => (s || s === 0 ? `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}` : '');

/** The length of a video file in seconds, read from its metadata in the browser; null when it cannot be read. */
export function videoSeconds(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = (n: number | null) => { URL.revokeObjectURL(url); v.removeAttribute('src'); resolve(n); };
    const timer = setTimeout(() => done(null), 8000);
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => { clearTimeout(timer); done(Number.isFinite(v.duration) ? v.duration : null); };
    v.onerror = () => { clearTimeout(timer); done(null); };
    v.src = url;
  });
}

/** Phone photos are often over the 5 MB limit: large images are scaled down to 2000 px as JPEG before upload. */
export async function shrinkImage(file: File): Promise<File> {
  if (!file.type.startsWith('image/') || file.type === 'image/gif' || file.size < 1_200_000) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext('2d')?.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/jpeg', 0.82));
    if (!blob || blob.size >= file.size) return file;
    return new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
  } catch {
    return file;
  }
}

/** Saves a blob as a file. */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** "Tower Park (TP)" */
export const siteName = (s: Pick<QsSite, 'name' | 'code'>) => (s.code ? `${s.name} (${s.code})` : s.name);

/** Sites split for pickers: admins (who reach every site) see the sites they work at first, as "My sites". */
export function siteGroups(sites: QsSites | null | undefined): { mine: QsSite[]; other: QsSite[]; grouped: boolean } {
  const list = sites?.sites || [];
  const mine = list.filter((s) => s.assigned);
  const grouped = Boolean(sites?.all) && mine.length > 0 && mine.length < list.length;
  return grouped ? { mine, other: list.filter((s) => !s.assigned), grouped } : { mine: list, other: [], grouped };
}

/** Options of a site filter (number values): for admins, their own sites first and marked. */
export function siteFilterOptions(sites: QsSites | null | undefined): { value: number; label: string }[] {
  const g = siteGroups(sites);
  return [...g.mine.map((s) => ({ value: s.id, label: g.grouped ? `${siteName(s)} · My site` : siteName(s) })), ...g.other.map((s) => ({ value: s.id, label: siteName(s) }))];
}

/** The site to pick for the person first: the server's pick (primary, else their only one), else the only site. */
export const firstSiteOf = (sites: QsSites | null | undefined): number | null =>
  sites?.primarySiteId ?? (sites?.sites.length === 1 ? sites.sites[0].id : null);

/** Days from the issue date to the due date of a new record of this priority; null = no default, people pick it. */
export const dueDaysOf = (form: QsForm | null | undefined, priority: QsPriority): number | null =>
  (form?.fields.priority?.on ? form.due_by_priority?.[priority] : null) ?? form?.due_days ?? null;
