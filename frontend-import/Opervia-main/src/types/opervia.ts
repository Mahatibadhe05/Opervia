/**
 * Domain contracts for Opervia aligned with the local Python API.
 */

export type Severity = 'critical' | 'warning' | 'normal';

export type SeverityFilter = 'attention' | 'all' | 'critical' | 'warning' | 'normal';

export type ApprovalStatus = 'draft' | 'approved' | 'needs_revision';

export type NoteSource = 'Deterministic' | 'Gemini-assisted' | 'Fallback';

export type Department = string;

export type TargetWindow =
  | 'Immediate (< 2h)'
  | 'Same Shift'
  | 'Within 24h'
  | 'Weekly Ops Review';

export type DataSourceMode = 'sample' | 'spreadsheet';

export interface OperationalFinding {
  id: string;
  category: string;
  department: Department;
  severity: Exclude<Severity, 'normal'>;
  summary: string;
  evidenceQuote: string;
  recommendedAction: string;
}

export interface ManagementNote {
  body: string;
  ownerDepartment: Department;
  targetWindow: TargetWindow;
  approvalStatus: ApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  updatedAt: string;
  isDirty?: boolean;
}

export interface ReviewException {
  id: string;
  reviewCode: string;
  operations?: {
    row: number;
    kind: string;
    status: string;
    dueDate: string;
    priority?: string;
    roomStatus?: string;
  };
  guestName: string;
  roomNumber: string;
  roomCategory: string;
  stayDates: string;
  reviewDate: string;
  channel: string;
  rating: number | null;
  severity: Severity;
  primaryDepartment: Department;
  headline: string;
  reviewText: string;
  findings: OperationalFinding[];
  managementNote: ManagementNote;
}

export interface AnalysisSummary {
  totalReviews: number;
  validRows?: number;
  invalidRows: number;
  needingAttention: number;
  criticalCount: number;
  warningCount: number;
  normalCount: number;
  totalFindings: number;
  approvedNotes: number;
  draftNotes: number;
  needsRevisionNotes: number;
}

export interface ExecutiveNoteDraft {
  title: string;
  summaryPreview: string;
  body: string;
  preparedBy: string;
  approvalStatus: ApprovalStatus;
  approvedBy: string | null;
  approvedAt: string | null;
  updatedAt: string;
}

export interface AnalysisRun {
  runId: string;
  backendNote?: string;
  executiveNote?: ExecutiveNoteDraft;
  noteSource: NoteSource;
  useGemini: boolean;
  geminiConfigured: boolean;
  logs: string[];
  categories: Record<string, number>;
  propertyName: string;
  propertyLocation: string;
  analysisDate: string; // YYYY-MM-DD
  sourceMode: DataSourceMode;
  sourceLabel: string;
  uploadedFileName: string | null;
  isPreviewData: boolean;
  generatedAt: string;
  reviews: ReviewException[];
  summary: AnalysisSummary;
}

export interface AnalysisSetupPayload {
  sourceMode: DataSourceMode;
  analysisDate: string;
  file?: File | null;
  propertyName?: string;
  useGemini?: boolean;
}

export interface ManagementNoteUpdatePayload {
  reviewId: string;
  body: string;
  ownerDepartment: Department;
  targetWindow: TargetWindow;
}

export interface ApprovalUpdatePayload {
  reviewId: string;
  approvalStatus: ApprovalStatus;
  reviewerLabel?: string;
  body?: string;
  ownerDepartment?: Department;
  targetWindow?: TargetWindow;
}

export interface ExecutiveNoteUpdatePayload {
  title: string;
  preparedBy: string;
  summaryPreview: string;
  body: string;
}

export interface ExecutiveApprovalPayload {
  approvalStatus: ApprovalStatus;
  reviewerLabel?: string;
  title?: string;
  preparedBy?: string;
  summaryPreview?: string;
  body?: string;
}
