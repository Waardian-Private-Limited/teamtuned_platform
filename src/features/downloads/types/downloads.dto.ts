export type ExportStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled' | 'expired';

export interface ExportJobDto {
  id: number;
  kind: string;
  title: string;
  status: ExportStatus;
  progress: number;
  processed: number;
  total: number;
  queue_position: number | null;
  file_name: string | null;
  file_size: number | null;
  error: string | null;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
  expires_at: string | null;
}

export interface OnboardingExportRequest {
  employeeIds: number[];
  layout?: 'combined' | 'separate';
  signature: 'digital' | 'manual';
  includeDocuments: boolean;
  includeSalary: boolean;
  revealSensitive: boolean;
}

/** One bank in a bank sheet, grouped by the IFSC bank code (or the typed name without one). */
export interface BankOptionDto {
  key: string;
  code: string | null;
  name: string;
  employees: number;
  amount: number;
}

export type BankMode = 'all' | 'only' | 'except';

/** Which banks a bank sheet keeps: every bank, only these, or every bank except these. */
export interface BankChoice {
  mode: BankMode;
  keys: string[];
}
