import type { QsEventType, QsFieldKey, QsGps, QsKind, QsListName, QsStatus, QsView } from '../types/qs.types';

export const QS_FEATURE = 'QUALITY_SAFETY_FEATURE';
export const QS_PERMS = { VIEW: 'QS_VIEW', MANAGE: 'QS_MANAGE', ADMIN: 'QS_ADMIN' } as const;
/** See every record of a site and the dashboard. */
export const QS_VIEW_PERMS = [QS_PERMS.VIEW, QS_PERMS.MANAGE, QS_PERMS.ADMIN];
/** Lists, site defaults, site layout. */
export const QS_MANAGE_PERMS = [QS_PERMS.MANAGE, QS_PERMS.ADMIN];

export const KINDS: QsKind[] = ['ncr', 'snag', 'safety'];

export const KIND: Record<QsKind, { title: string; one: string; short: string; path: string; category: string; raise: string }> = {
  ncr: { title: 'NCR', one: 'NCR', short: 'NCR', path: 'ncr', category: 'Category', raise: 'Raise NCR' },
  snag: { title: 'Snag list', one: 'Snag', short: 'Snag', path: 'snags', category: 'Snag type', raise: 'Add snag' },
  safety: { title: 'Safety observations', one: 'Safety observation', short: 'Safety', path: 'safety', category: 'Category', raise: 'Report observation' },
};
/** Full names for the NCR form header and similar. */
export const KIND_LONG: Record<QsKind, string> = { ncr: 'Non-Conformance Report', snag: 'Snag', safety: 'Safety observation' };
export const SYSTEM_KIND_LABEL: Record<string, string> = { qs_ncr: 'NCR', qs_snag: 'Snag', qs_safety: 'Safety observation' };

export const STATUS_LABEL: Record<QsStatus, string> = { open: 'Open', responded: 'To approve', closed: 'Closed', cancelled: 'Cancelled' };
export const STATUS_FILTERS: { value: QsStatus | 'active'; label: string }[] = [
  { value: 'active', label: 'Open or to approve' }, { value: 'open', label: 'Open' }, { value: 'responded', label: 'To approve' },
  { value: 'closed', label: 'Closed' }, { value: 'cancelled', label: 'Cancelled' },
];

export const VIEW_LABEL: Record<QsView, string> = { todo: 'To do', approve: 'To approve', raised: 'Raised by me', all: 'All', due: 'Due for me' };
export const VIEWS: QsView[] = ['todo', 'approve', 'raised', 'all'];

/** Fields of a kind's form, in the order the settings show them. */
export const FORM_FIELDS: QsFieldKey[] = ['location', 'category', 'work', 'face', 'action', 'severity', 'agency', 'costs', 'response_text'];
/** Always on (only required or not). */
export const ALWAYS_ON: QsFieldKey[] = ['location', 'response_text'];
/** Never required (costs are entered while fixing or approving). */
export const NEVER_REQUIRED: QsFieldKey[] = ['costs'];
/** Every kind keeps these lists; the list of a field the form hides is unused. Which field each list feeds: */
export const LIST_NAMES: QsListName[] = ['category', 'work', 'action', 'face', 'severity'];
export const LIST_FIELD: Record<QsListName, QsFieldKey> = { category: 'category', work: 'work', action: 'action', face: 'face', severity: 'severity' };
/** Most files one issue, response or comment takes (a form may set fewer). */
export const MEDIA_MAX_FILES = 10;

/** A record with no assignee is open: anyone working at its site can answer it. */
export const OPEN_ASSIGNEE = 'Open (anyone at the site)';
/** Placeholder of an empty assignee picker. */
export const OPEN_PICK = 'Open: anyone at the site';

export const EVENT_LABEL: Record<QsEventType, string> = {
  raised: 'Raised', edited: 'Edited', responded: 'Work submitted', approved: 'Approved', sent_back: 'Sent back', closed: 'Closed',
  reassigned: 'Reassigned', due_changed: 'Due date changed', comment: 'Comment', cancelled: 'Cancelled', withdrawn: 'Response withdrawn',
};

/** The location rule of a kind's form. */
export const GPS_OPTIONS: { value: QsGps; label: string; hint: string }[] = [
  { value: 'record', label: 'Record location when available', hint: 'Saved with each step when the phone gives it. Never stops anyone.' },
  { value: 'required', label: 'Location required on site', hint: 'Raising and submitting work need location on, inside the site’s geofence when it has one.' },
];
