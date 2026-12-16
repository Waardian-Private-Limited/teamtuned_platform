import type { PartyTag } from '../api/parties.api';
import type { BmsPart, ItemType, LevelWho, PhotoRule, ProofRule, SignoffRule, StagePer } from '../api/setup.api';
import type { BoardStateName, EventType, InspectionBox, InspectionResult, InspectionStatus } from '../api/inspections.api';

export const PART_LABEL: Record<BmsPart, string> = { quality: 'Quality', safety: 'Safety' };

export const ITEM_TYPES: { value: ItemType; label: string }[] = [
  { value: 'check', label: 'OK-check' }, { value: 'number', label: 'Number' }, { value: 'text', label: 'Text' }, { value: 'photo', label: 'Photo' },
];
export const PHOTO_RULES: { value: PhotoRule; label: string }[] = [
  { value: 'not_ok', label: 'Only if Not OK' }, { value: 'always', label: 'Always' }, { value: 'never', label: 'Never' },
];

export const PER_OPTIONS: { value: StagePer; label: string }[] = [{ value: 'level', label: 'Once per level' }, { value: 'pour', label: 'Once per pour' }];
export const SIGNOFF_OPTIONS: { value: SignoffRule; label: string }[] = [
  { value: 'none', label: 'None' }, { value: 'optional', label: 'Optional' }, { value: 'required', label: 'Required' },
];
export const PROOF_OPTIONS: { value: ProofRule; label: string }[] = [{ value: 'photo', label: 'Photo' }, { value: 'pdf', label: 'PDF' }, { value: 'either', label: 'Either' }];
export const SIGNER_TAGS: { value: PartyTag; label: string }[] = [
  { value: 'customer', label: 'Customer' }, { value: 'consultant', label: 'Consultant / PMC' }, { value: 'lab', label: 'Lab' },
  { value: 'contractor', label: 'Contractor' }, { value: 'supplier', label: 'Supplier' },
];
export const TAG_WORD: Record<PartyTag, string> = { customer: 'customer', consultant: 'consultant', lab: 'lab', contractor: 'contractor', supplier: 'supplier' };

export const WHO_OPTIONS: { value: LevelWho; label: string }[] = [
  { value: 'raiser', label: 'Raised by' }, { value: 'site_incharge', label: 'Site in-charge' }, { value: 'site_role', label: 'Role at site' }, { value: 'people', label: 'Named people' },
];

export const STATUS_LABEL: Record<InspectionStatus, string> = {
  open: 'Open', submitted: 'Waiting for approval', signoff: 'Client sign-off', approved: 'Approved', rejected: 'Rejected', cancelled: 'Cancelled',
};
export const STATUS_FILTERS: { value: InspectionStatus | 'active'; label: string }[] = [
  { value: 'active', label: 'Not finished' }, { value: 'open', label: 'Open' }, { value: 'submitted', label: 'Waiting for approval' },
  { value: 'signoff', label: 'Client sign-off' }, { value: 'approved', label: 'Approved' }, { value: 'rejected', label: 'Rejected' }, { value: 'cancelled', label: 'Cancelled' },
];
export const RESULT_LABEL: Record<InspectionResult, string> = { ok: 'All OK', comments: 'OK with comments', rejected: 'Not OK' };

export const BOXES: { value: InspectionBox; label: string; empty: string }[] = [
  { value: 'todo', label: 'To do', empty: 'Nothing for you to inspect' },
  { value: 'approve', label: 'To approve', empty: 'Nothing waiting for your approval' },
  { value: 'signoff', label: 'Client sign-off', empty: 'Nothing waiting for a client sign-off' },
  { value: 'raised', label: 'Raised by me', empty: 'You have nothing open that you raised' },
  { value: 'all', label: 'All', empty: 'No inspections yet' },
];

export const BOARD_LABEL: Record<BoardStateName, string> = {
  approved: 'Approved', submitted: 'Waiting for approval', signoff: 'Client sign-off', open: 'Open', can_raise: 'Can raise', blocked: 'Blocked',
};

export const EVENT_LABEL: Record<EventType, string> = {
  raised: 'Raised', submitted: 'Inspected', approved: 'Approved', sent_back: 'Sent back', rejected: 'Rejected', withdrawn: 'Approval withdrawn',
  signoff_waiting: 'Waiting for client sign-off', completed: 'Approved by every level', signed_off: 'Sign-off recorded', reassigned: 'Inspector changed',
  cancelled: 'Cancelled', comment: 'Comment',
};

/** Shown only on old inspections raised before an inspector was required (anyone at the site could inspect them). New ones always name one person. */
export const ANYONE = 'Anyone at the site';
/** Proof file types per stage rule. */
export const PROOF_ACCEPT: Record<ProofRule, string> = { photo: 'image/jpeg,image/png', pdf: 'application/pdf', either: 'image/jpeg,image/png,application/pdf' };
