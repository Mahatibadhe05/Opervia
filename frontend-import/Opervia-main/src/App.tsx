import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Menu, RefreshCw } from 'lucide-react';
import { ExceptionDetailDrawer } from './components/ExceptionDetailDrawer';
import { ExceptionQueueCard } from './components/ExceptionQueueCard';
import { ExecutionLogsPanel } from './components/ExecutionLogsPanel';
import { ManagementNoteCard } from './components/ManagementNoteCard';
import { ManagementNoteEditorView } from './components/ManagementNoteEditorView';
import { OperationsOverviewCard } from './components/OperationsOverviewCard';
import { Sidebar, type WorkspaceSection } from './components/Sidebar';
import { UploadSpreadsheetModal } from './components/UploadSpreadsheetModal';
import { createEmptyAnalysisRun } from './data/syntheticDataset';
import { operviaClient } from './services/operviaApi';
import type {
  AnalysisRun,
  AnalysisSetupPayload,
  ApprovalStatus,
  Department,
  ExecutiveNoteDraft,
  ExecutiveNoteUpdatePayload,
  Severity,
  SeverityFilter,
  TargetWindow,
} from './types/opervia';
import { buildDefaultExecutiveNote } from './utils/exportBrief';

const SEVERITY_RANK: Record<Severity, number> = {
  critical: 0,
  warning: 1,
  normal: 2,
};

export default function App() {
  const [run, setRun] = useState<AnalysisRun>(() => createEmptyAnalysisRun());
  const [executiveNote, setExecutiveNote] = useState<ExecutiveNoteDraft>(() =>
    buildDefaultExecutiveNote(createEmptyAnalysisRun())
  );

  const [activeSection, setActiveSection] = useState<WorkspaceSection>('overview');
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>('attention');
  const [departmentFilter, setDepartmentFilter] = useState<Department | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [reviewingRecordId, setReviewingRecordId] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [isLoadingRun, setIsLoadingRun] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [statusToast, setStatusToast] = useState<string | null>(null);

  const loadInitialRun = useCallback(async () => {
    setIsLoadingRun(true);
    setRunError(null);
    try {
      const nextRun = await operviaClient.loadAnalysisRun();
      setRun(nextRun);
      setExecutiveNote(buildDefaultExecutiveNote(nextRun));
    } catch (error) {
      setRunError(
        error instanceof Error ? error.message : 'Unable to reach Opervia backend.'
      );
    } finally {
      setIsLoadingRun(false);
    }
  }, []);

  useEffect(() => {
    void loadInitialRun();
  }, [loadInitialRun]);

  const showToast = (msg: string) => {
    setStatusToast(msg);
    window.setTimeout(() => {
      setStatusToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  };

  // Filtered and sorted records from the underlying dataset
  const filteredReviews = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const matched = run.reviews.filter((record) => {
      if (severityFilter === 'attention' && record.severity === 'normal') return false;
      if (severityFilter === 'critical' && record.severity !== 'critical') return false;
      if (severityFilter === 'warning' && record.severity !== 'warning') return false;
      if (severityFilter === 'normal' && record.severity !== 'normal') return false;

      if (departmentFilter !== 'All' && record.primaryDepartment !== departmentFilter) {
        return false;
      }

      if (query) {
        const haystack = [
          record.reviewCode,
          record.roomNumber,
          record.primaryDepartment,
          record.headline,
          record.reviewText,
          ...record.findings.map((f) => `${f.category} ${f.summary}`),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    return [...matched].sort((a, b) => {
      const rankDiff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
      if (rankDiff !== 0) return rankDiff;
      return b.findings.length - a.findings.length;
    });
  }, [run.reviews, severityFilter, departmentFilter, searchQuery]);

  const departments = useMemo(
    () => [...new Set(run.reviews.map((record) => record.primaryDepartment))].sort(),
    [run.reviews]
  );

  const reviewingIndex = useMemo(
    () =>
      reviewingRecordId
        ? filteredReviews.findIndex((r) => r.id === reviewingRecordId)
        : -1,
    [filteredReviews, reviewingRecordId]
  );

  const reviewingRecord = useMemo(
    () =>
      reviewingRecordId
        ? run.reviews.find((r) => r.id === reviewingRecordId) ?? null
        : null,
    [run.reviews, reviewingRecordId]
  );

  const handleRunAnalysis = async (payload: AnalysisSetupPayload) => {
    setIsLoadingRun(true);
    setRunError(null);
    try {
      const nextRun = await operviaClient.loadAnalysisRun(payload);
      setRun(nextRun);
      setExecutiveNote(buildDefaultExecutiveNote(nextRun));
      setSeverityFilter(nextRun.summary.needingAttention > 0 ? 'attention' : 'all');
      setDepartmentFilter('All');
      setSearchQuery('');
      setReviewingRecordId(null);
      setUploadModalOpen(false);
      showToast(
        `Loaded ${nextRun.summary.totalReviews} records (${nextRun.summary.needingAttention} needing attention · ${nextRun.noteSource}).`
      );
    } catch (err) {
      setRunError(err instanceof Error ? err.message : 'Could not load spreadsheet.');
    } finally {
      setIsLoadingRun(false);
    }
  };

  const handleSaveRecordNote = async (
    reviewId: string,
    body: string,
    ownerDepartment: Department,
    targetWindow: TargetWindow
  ) => {
    const updated = await operviaClient.saveManagementNote(run, {
      reviewId,
      body,
      ownerDepartment,
      targetWindow,
    });
    setRun(updated);
  };

  const handleUpdateRecordApproval = async (
    reviewId: string,
    approvalStatus: ApprovalStatus,
    draftOverrides?: {
      body: string;
      ownerDepartment: Department;
      targetWindow: TargetWindow;
    }
  ) => {
    const updated = await operviaClient.updateApproval(run, {
      reviewId,
      approvalStatus,
      reviewerLabel: 'Duty Manager',
      ...draftOverrides,
    });
    setRun(updated);
    if (approvalStatus === 'approved') {
      showToast('Record follow-up note approved.');
    } else if (approvalStatus === 'needs_revision') {
      showToast('Record note flagged for revision.');
    } else {
      showToast('Record note returned to draft.');
    }
  };

  const handleSaveExecutiveDraft = async (updates: ExecutiveNoteUpdatePayload) => {
    const result = await operviaClient.saveExecutiveNote(run.runId, updates);
    setExecutiveNote(result.executiveNote);
    setRun((prev) => ({ ...prev, logs: result.logs, executiveNote: result.executiveNote }));
  };

  const handleUpdateExecutiveStatus = async (
    approvalStatus: ApprovalStatus,
    draftOverrides?: ExecutiveNoteUpdatePayload
  ) => {
    const result = await operviaClient.updateExecutiveApproval(run.runId, {
      approvalStatus,
      reviewerLabel: 'Duty Manager',
      ...draftOverrides,
    });
    setExecutiveNote(result.executiveNote);
    setRun((prev) => ({ ...prev, logs: result.logs, executiveNote: result.executiveNote }));

    if (approvalStatus === 'approved') {
      showToast('Management note approved and ready for export.');
    } else if (approvalStatus === 'needs_revision') {
      showToast('Management note flagged for revision.');
    } else {
      showToast('Management note returned to draft status.');
    }
  };

  const handleRegenerateExecutiveDraft = async () => {
    const result = await operviaClient.resetExecutiveNote(run.runId);
    setExecutiveNote(result.executiveNote);
    setRun((prev) => ({ ...prev, logs: result.logs, executiveNote: result.executiveNote }));
    showToast('Rebuilt management note draft from backend findings.');
  };

  const handleOverviewSeverityClick = (filter: SeverityFilter) => {
    setSeverityFilter(filter);
    if (filter === 'normal') {
      setActiveSection('queue');
    }
  };

  const handleStepRecord = (delta: -1 | 1) => {
    if (reviewingIndex === -1) return;
    const nextIdx = reviewingIndex + delta;
    if (nextIdx >= 0 && nextIdx < filteredReviews.length) {
      setReviewingRecordId(filteredReviews[nextIdx].id);
    }
  };

  const handleResetFilters = () => {
    setSeverityFilter('attention');
    setDepartmentFilter('All');
    setSearchQuery('');
  };

  return (
    <div className="min-h-screen flex bg-[#F8F2EB] text-[#24192B]">
      {/* Compact Deep Aubergine Sidebar */}
      <Sidebar
        run={run}
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      {/* Main Warm Ivory Canvas */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Mobile Top Bar */}
        <header className="lg:hidden flex items-center justify-between px-4 py-3 bg-[#211827] text-[#F6EFE7] sticky top-0 z-30">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Open navigation menu"
            className="p-2 -ml-1.5 rounded-lg text-[#F6EFE7] hover:bg-[#32243B] transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setActiveSection('overview')}
            className="flex items-center gap-2"
          >
            <span
              className="text-[20px] font-medium tracking-[0.01em]"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Opervia
            </span>
          </button>

          <button
            type="button"
            onClick={() => setUploadModalOpen(true)}
            className="px-3 py-1.5 rounded-lg bg-[#69455C] text-[12px] font-medium text-[#FDF9F5] whitespace-nowrap"
          >
            Upload
          </button>
        </header>

        {/* Visible Backend / Initial-Load Error Banner */}
        {runError && (
          <div
            role="alert"
            className="mx-4 sm:mx-6 lg:mx-7 mt-4 px-4 py-3 rounded-xl bg-[#F6C8C4]/65 border border-[#E09B95] text-[13px] text-[#5B2023] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{runError}</span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isLoadingRun}
                onClick={() => void loadInitialRun()}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#5B2023] text-[#FDF9F5] text-[12px] font-medium hover:opacity-90 disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Retry</span>
              </button>
              <button
                type="button"
                onClick={() => setRunError(null)}
                className="text-[12px] font-semibold text-[#5B2023] hover:underline"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Quiet Brass/Plum Confirmation Banner */}
        {statusToast && (
          <div
            role="status"
            aria-live="polite"
            className="mx-4 sm:mx-6 lg:mx-7 mt-4 px-4 py-2.5 rounded-xl bg-[#EFE6EC] border border-[#DAC7D4] text-[13px] text-[#24192B] flex items-center justify-between gap-4"
          >
            <span>{statusToast}</span>
            <button
              type="button"
              onClick={() => setStatusToast(null)}
              className="text-[12px] font-semibold text-[#69455C] hover:underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Main Content Container */}
        <main className="flex-1 p-4 sm:p-6 lg:px-7 lg:py-6 max-w-[1360px] w-full mx-auto space-y-5">
          {activeSection === 'overview' && (
            <>
              <OperationsOverviewCard
                run={run}
                activeSeverityFilter={severityFilter}
                onOpenUploadModal={() => setUploadModalOpen(true)}
                onSelectSeverity={handleOverviewSeverityClick}
              />

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
                <div className="lg:col-span-8 min-w-0">
                  <ExceptionQueueCard
                    reviews={filteredReviews}
                    departments={departments}
                    categories={run.categories}
                    summary={run.summary}
                    severityFilter={severityFilter}
                    departmentFilter={departmentFilter}
                    searchQuery={searchQuery}
                    mode="overview"
                    isLoading={isLoadingRun}
                    onSeverityChange={setSeverityFilter}
                    onDepartmentChange={setDepartmentFilter}
                    onSearchChange={setSearchQuery}
                    onReviewRecord={(id) => setReviewingRecordId(id)}
                    onOpenFullQueue={() => setActiveSection('queue')}
                    onResetFilters={handleResetFilters}
                  />
                </div>

                <div className="lg:col-span-4 min-w-0">
                  <ManagementNoteCard
                    note={executiveNote}
                    noteSource={run.noteSource}
                    onReviewDraft={() => setActiveSection('note')}
                  />
                </div>
              </div>

              <ExecutionLogsPanel logs={run.logs} noteSource={run.noteSource} />
            </>
          )}

          {activeSection === 'queue' && (
            <>
              <OperationsOverviewCard
                run={run}
                activeSeverityFilter={severityFilter}
                onOpenUploadModal={() => setUploadModalOpen(true)}
                onSelectSeverity={setSeverityFilter}
              />

              <ExceptionQueueCard
                reviews={filteredReviews}
                departments={departments}
                categories={run.categories}
                summary={run.summary}
                severityFilter={severityFilter}
                departmentFilter={departmentFilter}
                searchQuery={searchQuery}
                mode="full"
                isLoading={isLoadingRun}
                onSeverityChange={setSeverityFilter}
                onDepartmentChange={setDepartmentFilter}
                onSearchChange={setSearchQuery}
                onReviewRecord={(id) => setReviewingRecordId(id)}
                onResetFilters={handleResetFilters}
              />

              <ExecutionLogsPanel logs={run.logs} noteSource={run.noteSource} />
            </>
          )}

          {activeSection === 'note' && (
            <>
              <ManagementNoteEditorView
                run={run}
                note={executiveNote}
                onSaveDraft={handleSaveExecutiveDraft}
                onUpdateStatus={handleUpdateExecutiveStatus}
                onRegenerateDraft={handleRegenerateExecutiveDraft}
                onBackToOverview={() => setActiveSection('overview')}
                onExportToast={showToast}
              />
              <ExecutionLogsPanel logs={run.logs} noteSource={run.noteSource} />
            </>
          )}
        </main>
      </div>

      {/* Interactive Exception Detail Drawer */}
      <ExceptionDetailDrawer
        run={run}
        review={reviewingRecord}
        departments={departments}
        currentIndex={reviewingIndex}
        totalInList={filteredReviews.length}
        onClose={() => setReviewingRecordId(null)}
        onStep={handleStepRecord}
        onSaveNote={handleSaveRecordNote}
        onUpdateApproval={handleUpdateRecordApproval}
        onExportToast={showToast}
      />

      {/* Upload Spreadsheet & Analysis Date Modal */}
      <UploadSpreadsheetModal
        open={uploadModalOpen}
        run={run}
        isLoading={isLoadingRun}
        error={runError}
        onClose={() => setUploadModalOpen(false)}
        onRunAnalysis={handleRunAnalysis}
      />
    </div>
  );
}
