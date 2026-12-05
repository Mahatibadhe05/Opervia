import type {
  AnalysisRun,
  AnalysisSummary,
  ReviewException,
} from '../types/opervia';

export const DEFAULT_PROPERTY_NAME = 'Opervia';
export const DEFAULT_ANALYSIS_DATE = '2026-12-05';

export function computeAnalysisSummary(
  reviews: ReviewException[],
  invalidRows: number = 0,
  validRows?: number
): AnalysisSummary {
  let criticalCount = 0;
  let warningCount = 0;
  let normalCount = 0;
  let totalFindings = 0;
  let approvedNotes = 0;
  let draftNotes = 0;
  let needsRevisionNotes = 0;

  for (const review of reviews) {
    if (review.severity === 'critical') criticalCount += 1;
    else if (review.severity === 'warning') warningCount += 1;
    else normalCount += 1;

    totalFindings += review.findings.length;

    if (review.managementNote.approvalStatus === 'approved') approvedNotes += 1;
    else if (review.managementNote.approvalStatus === 'needs_revision') needsRevisionNotes += 1;
    else draftNotes += 1;
  }

  return {
    totalReviews: reviews.length,
    validRows: validRows ?? reviews.length - invalidRows,
    invalidRows,
    needingAttention: criticalCount + warningCount,
    criticalCount,
    warningCount,
    normalCount,
    totalFindings,
    approvedNotes,
    draftNotes,
    needsRevisionNotes,
  };
}

export function createEmptyAnalysisRun(
  analysisDate: string = DEFAULT_ANALYSIS_DATE,
  propertyName: string = DEFAULT_PROPERTY_NAME
): AnalysisRun {
  return {
    runId: '',
    propertyName,
    propertyLocation: '',
    analysisDate,
    sourceMode: 'sample',
    sourceLabel: 'Synthetic sample (100 records)',
    uploadedFileName: null,
    isPreviewData: false,
    generatedAt: `${analysisDate}T00:00:00Z`,
    noteSource: 'Deterministic',
    useGemini: false,
    geminiConfigured: false,
    logs: [],
    categories: {},
    reviews: [],
    summary: computeAnalysisSummary([], 0, 0),
  };
}

export const SAMPLE_UPLOAD_CSV =
  'record_id,department,room_id,kind,status,due_date,priority,room_status\n' +
  'OP-001,Engineering,H-201,maintenance,open,2026-12-04,medium,occupied\n' +
  'OP-002,Engineering,H-202,maintenance,in_progress,2026-12-06,high,available\n' +
  'OP-003,Engineering,H-203,maintenance,open,2026-12-04,high,available\n' +
  'OP-004,Engineering,H-204,maintenance,resolved,2026-12-04,high,available\n' +
  'OP-005,Engineering,H-205,maintenance,open,2026-12-05,medium,out_of_service\n' +
  'OP-006,Rooms Care,H-206,housekeeping,pending,2026-12-04,medium,occupied\n' +
  'OP-007,Rooms Care,H-207,housekeeping,in_progress,2026-12-05,medium,available\n' +
  'OP-008,Rooms Care,H-208,housekeeping,completed,2026-12-04,low,available\n' +
  'OP-009,Revenue Desk,H-209,payment,outstanding,2026-12-04,medium,n/a\n' +
  'OP-010,Revenue Desk,H-210,payment,outstanding,2026-12-06,low,n/a\n' +
  'OP-011,Revenue Desk,H-211,payment,paid,2026-12-04,low,n/a\n' +
  'OP-012,Guest Operations,H-212,incident,open,2026-12-06,high,occupied\n' +
  'OP-013,Guest Operations,H-213,incident,investigating,2026-12-04,high,out_of_service\n' +
  'OP-014,Guest Operations,H-214,incident,resolved,2026-12-04,high,occupied\n' +
  'OP-015,Guest Operations,H-215,incident,open,2026-12-04,medium,occupied\n' +
  'OP-016,Engineering,H-216,maintenance,completed,2026-12-04,high,available\n' +
  'OP-017,Rooms Care,H-217,housekeeping,pending,2026-02-30,medium,occupied\n' +
  'OP-018,Revenue Desk,H-218,payment,outstanding,,medium,n/a\n' +
  'OP-019,Guest Operations,H-219,incident,open,2026-12-05,urgent,occupied\n' +
  'OP-020,Engineering,H-220,maintenance,in_progress,2026-12-06,medium,occupied\n' +
  'OP-021,Engineering,H-221,maintenance,open,2026-12-04,medium,occupied\n' +
  'OP-022,Engineering,H-222,maintenance,in_progress,2026-12-06,high,available\n' +
  'OP-023,Engineering,H-223,maintenance,open,2026-12-04,high,available\n' +
  'OP-024,Engineering,H-224,maintenance,resolved,2026-12-04,high,available\n' +
  'OP-025,Engineering,H-225,maintenance,open,2026-12-05,medium,out_of_service\n' +
  'OP-026,Rooms Care,H-226,housekeeping,pending,2026-12-04,medium,occupied\n' +
  'OP-027,Rooms Care,H-227,housekeeping,in_progress,2026-12-05,medium,available\n' +
  'OP-028,Rooms Care,H-228,housekeeping,completed,2026-12-04,low,available\n' +
  'OP-029,Revenue Desk,H-201,payment,outstanding,2026-12-04,medium,n/a\n' +
  'OP-030,Revenue Desk,H-202,payment,outstanding,2026-12-06,low,n/a\n' +
  'OP-031,Revenue Desk,H-203,payment,paid,2026-12-04,low,n/a\n' +
  'OP-032,Guest Operations,H-204,incident,open,2026-12-06,high,occupied\n' +
  'OP-033,Guest Operations,H-205,incident,investigating,2026-12-04,high,out_of_service\n' +
  'OP-034,Guest Operations,H-206,incident,resolved,2026-12-04,high,occupied\n' +
  'OP-035,Guest Operations,H-207,incident,open,2026-12-04,medium,occupied\n' +
  'OP-036,Engineering,H-208,maintenance,completed,2026-12-04,high,available\n' +
  'OP-037,Rooms Care,H-209,housekeeping,pending,2026-02-30,medium,occupied\n' +
  'OP-038,Revenue Desk,H-210,payment,outstanding,,medium,n/a\n' +
  'OP-039,Guest Operations,H-211,incident,open,2026-12-05,urgent,occupied\n' +
  'OP-040,Engineering,H-212,maintenance,in_progress,2026-12-06,medium,occupied\n' +
  'OP-041,Engineering,H-213,maintenance,open,2026-12-04,medium,occupied\n' +
  'OP-042,Engineering,H-214,maintenance,in_progress,2026-12-06,high,available\n' +
  'OP-043,Engineering,H-215,maintenance,open,2026-12-04,high,available\n' +
  'OP-044,Engineering,H-216,maintenance,resolved,2026-12-04,high,available\n' +
  'OP-045,Engineering,H-217,maintenance,open,2026-12-05,medium,out_of_service\n' +
  'OP-046,Rooms Care,H-218,housekeeping,pending,2026-12-04,medium,occupied\n' +
  'OP-047,Rooms Care,H-219,housekeeping,in_progress,2026-12-05,medium,available\n' +
  'OP-048,Rooms Care,H-220,housekeeping,completed,2026-12-04,low,available\n' +
  'OP-049,Revenue Desk,H-221,payment,outstanding,2026-12-04,medium,n/a\n' +
  'OP-050,Revenue Desk,H-222,payment,outstanding,2026-12-06,low,n/a\n' +
  'OP-051,Revenue Desk,H-223,payment,paid,2026-12-04,low,n/a\n' +
  'OP-052,Guest Operations,H-224,incident,open,2026-12-06,high,occupied\n' +
  'OP-053,Guest Operations,H-225,incident,investigating,2026-12-04,high,out_of_service\n' +
  'OP-054,Guest Operations,H-226,incident,resolved,2026-12-04,high,occupied\n' +
  'OP-055,Guest Operations,H-227,incident,open,2026-12-04,medium,occupied\n' +
  'OP-056,Engineering,H-228,maintenance,completed,2026-12-04,high,available\n' +
  'OP-057,Rooms Care,H-201,housekeeping,pending,2026-02-30,medium,occupied\n' +
  'OP-058,Revenue Desk,H-202,payment,outstanding,,medium,n/a\n' +
  'OP-059,Guest Operations,H-203,incident,open,2026-12-05,urgent,occupied\n' +
  'OP-060,Engineering,H-204,maintenance,in_progress,2026-12-06,medium,occupied\n' +
  'OP-061,Engineering,H-205,maintenance,open,2026-12-04,medium,occupied\n' +
  'OP-062,Engineering,H-206,maintenance,in_progress,2026-12-06,high,available\n' +
  'OP-063,Engineering,H-207,maintenance,open,2026-12-04,high,available\n' +
  'OP-064,Engineering,H-208,maintenance,resolved,2026-12-04,high,available\n' +
  'OP-065,Engineering,H-209,maintenance,open,2026-12-05,medium,out_of_service\n' +
  'OP-066,Rooms Care,H-210,housekeeping,pending,2026-12-04,medium,occupied\n' +
  'OP-067,Rooms Care,H-211,housekeeping,in_progress,2026-12-05,medium,available\n' +
  'OP-068,Rooms Care,H-212,housekeeping,completed,2026-12-04,low,available\n' +
  'OP-069,Revenue Desk,H-213,payment,outstanding,2026-12-04,medium,n/a\n' +
  'OP-070,Revenue Desk,H-214,payment,outstanding,2026-12-06,low,n/a\n' +
  'OP-071,Revenue Desk,H-215,payment,paid,2026-12-04,low,n/a\n' +
  'OP-072,Guest Operations,H-216,incident,open,2026-12-06,high,occupied\n' +
  'OP-073,Guest Operations,H-217,incident,investigating,2026-12-04,high,out_of_service\n' +
  'OP-074,Guest Operations,H-218,incident,resolved,2026-12-04,high,occupied\n' +
  'OP-075,Guest Operations,H-219,incident,open,2026-12-04,medium,occupied\n' +
  'OP-076,Engineering,H-220,maintenance,completed,2026-12-04,high,available\n' +
  'OP-077,Rooms Care,H-221,housekeeping,pending,2026-02-30,medium,occupied\n' +
  'OP-078,Revenue Desk,H-222,payment,outstanding,,medium,n/a\n' +
  'OP-079,Guest Operations,H-223,incident,open,2026-12-05,urgent,occupied\n' +
  'OP-080,Engineering,H-224,maintenance,in_progress,2026-12-06,medium,occupied\n' +
  'OP-081,Engineering,H-225,maintenance,open,2026-12-04,medium,occupied\n' +
  'OP-082,Engineering,H-226,maintenance,in_progress,2026-12-06,high,available\n' +
  'OP-083,Engineering,H-227,maintenance,open,2026-12-04,high,available\n' +
  'OP-084,Engineering,H-228,maintenance,resolved,2026-12-04,high,available\n' +
  'OP-085,Engineering,H-201,maintenance,open,2026-12-05,medium,out_of_service\n' +
  'OP-086,Rooms Care,H-202,housekeeping,pending,2026-12-04,medium,occupied\n' +
  'OP-087,Rooms Care,H-203,housekeeping,in_progress,2026-12-05,medium,available\n' +
  'OP-088,Rooms Care,H-204,housekeeping,completed,2026-12-04,low,available\n' +
  'OP-089,Revenue Desk,H-205,payment,outstanding,2026-12-04,medium,n/a\n' +
  'OP-090,Revenue Desk,H-206,payment,outstanding,2026-12-06,low,n/a\n' +
  'OP-091,Revenue Desk,H-207,payment,paid,2026-12-04,low,n/a\n' +
  'OP-092,Guest Operations,H-208,incident,open,2026-12-06,high,occupied\n' +
  'OP-093,Guest Operations,H-209,incident,investigating,2026-12-04,high,out_of_service\n' +
  'OP-094,Guest Operations,H-210,incident,resolved,2026-12-04,high,occupied\n' +
  'OP-095,Guest Operations,H-211,incident,open,2026-12-04,medium,occupied\n' +
  'OP-096,Engineering,H-212,maintenance,completed,2026-12-04,high,available\n' +
  'OP-097,Rooms Care,H-213,housekeeping,pending,2026-02-30,medium,occupied\n' +
  'OP-098,Revenue Desk,H-214,payment,outstanding,,medium,n/a\n' +
  'OP-099,Guest Operations,H-215,incident,open,2026-12-05,urgent,occupied\n' +
  'OP-099,Engineering,H-216,maintenance,in_progress,2026-12-06,medium,occupied\n';
