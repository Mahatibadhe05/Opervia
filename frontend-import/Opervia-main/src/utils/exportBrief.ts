import type {
  AnalysisRun,
  Department,
  ExecutiveNoteDraft,
  ReviewException,
} from '../types/opervia';

export function formatDisplayDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  const day = String(dt.getUTCDate()).padStart(2, '0');
  const month = new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    timeZone: 'UTC',
  }).format(dt);
  const year = dt.getUTCFullYear();
  return `${day} ${month} ${year}`;
}

function getTopDepartments(reviews: ReviewException[], limit: number): Department[] {
  const counts = new Map<Department, number>();
  for (const r of reviews) {
    counts.set(r.primaryDepartment, (counts.get(r.primaryDepartment) || 0) + 1);
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([dept]) => dept);
}

export function buildDefaultExecutiveNote(run: AnalysisRun): ExecutiveNoteDraft {
  if (run.executiveNote) {
    return { ...run.executiveNote };
  }

  const { summary } = run;
  const topCriticalDepts = getTopDepartments(
    run.reviews.filter((r) => r.severity === 'critical'),
    2
  );
  const topWarningDepts = getTopDepartments(
    run.reviews.filter((r) => r.severity === 'warning'),
    2
  );

  const criticalFocus =
    topCriticalDepts.length > 0
      ? topCriticalDepts.map((d) => d.toLowerCase()).join(' and ')
      : 'critical items';
  const warningFocus =
    topWarningDepts.length > 0
      ? topWarningDepts.map((d) => d.toLowerCase()).join(' and ')
      : 'warning items';

  const summaryPreview =
    summary.totalReviews === 0
      ? 'No records loaded yet.'
      : `${summary.needingAttention} of ${summary.totalReviews} records need attention across ${summary.totalFindings} findings (${summary.criticalCount} critical in ${criticalFocus}, ${summary.warningCount} warning in ${warningFocus}).`;

  return {
    title: 'Operations note',
    summaryPreview,
    body: run.backendNote ?? '',
    preparedBy: 'Duty Operations Manager',
    approvalStatus: 'draft',
    approvedBy: null,
    approvedAt: null,
    updatedAt: run.generatedAt,
  };
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export function downloadSampleCsvTemplate(sampleCsv: string): void {
  const blob = new Blob([sampleCsv], { type: 'text/csv;charset=utf-8' });
  triggerBlobDownload(blob, 'opervia-sample-operations-template.csv');
}
