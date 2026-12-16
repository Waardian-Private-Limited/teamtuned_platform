import type { BillStatus, MeasurementStatus, PaymentKind, PayMode } from '../api/billing.api';
import type { Direction } from '../api/commercial.api';

/** Who sees the measurement book (org admins always; certifiers asked by an approval open the page from the inbox). */
export const MEASURE_VIEW_PERMS = ['BMS_MEASURE', 'BMS_CERTIFY', 'BMS_BILLING', 'BMS_COMMERCIAL_VIEW', 'BMS_COMMERCIAL_MANAGE', 'BMS_ADMIN'];
/** Who sees bills (org admins always). */
export const BILL_VIEW_PERMS = ['BMS_BILLING', 'BMS_BILL_APPROVE', 'BMS_COMMERCIAL_VIEW', 'BMS_COMMERCIAL_MANAGE', 'BMS_ADMIN'];
/** Who makes bills and records payments. */
export const BILL_MAKE_PERMS = ['BMS_BILLING'];
/** Anyone with a part in the commercial side: the nav group shows for them. */
export const COMMERCIAL_ANY_PERMS = Array.from(new Set([...MEASURE_VIEW_PERMS, ...BILL_VIEW_PERMS]));

export const MEASUREMENT_STATUS_LABEL: Record<MeasurementStatus, string> = {
  draft: 'Sent back', submitted: 'Waiting', certified: 'Certified', rejected: 'Rejected',
};

export const BILL_STATUS_LABEL: Record<BillStatus, string> = {
  draft: 'Draft', submitted: 'Waiting', approved: 'Approved', certified: 'Certified', paid: 'Paid', void: 'Void',
};

/** Bills list: which way the money goes. */
export const BILL_DIRECTION_LABEL: Record<Direction, string> = { receivable: 'To customers', payable: 'From contractors' };

export const PAY_MODE_LABEL: Record<PayMode, string> = { bank: 'Bank', cheque: 'Cheque', upi: 'UPI', cash: 'Cash', other: 'Other' };
export const PAY_MODES = Object.keys(PAY_MODE_LABEL) as PayMode[];
/** These need a reference (UTR or cheque number). */
export const NEEDS_REFERENCE: PayMode[] = ['bank', 'cheque', 'upi'];
export const referenceLabel = (mode: PayMode) => (mode === 'cheque' ? 'Cheque number' : mode === 'upi' ? 'UPI reference' : 'UTR / reference');

export const paymentKindLabel = (kind: PaymentKind, direction: Direction) =>
  kind === 'bill' ? (direction === 'receivable' ? 'Received' : 'Paid')
    : kind === 'retention' ? 'Retention released'
      : direction === 'receivable' ? 'Advance received' : 'Advance given';

/** Proof of payment or certification: a photo or a PDF. */
export const PROOF_FILES = 'image/jpeg,image/png,application/pdf';
