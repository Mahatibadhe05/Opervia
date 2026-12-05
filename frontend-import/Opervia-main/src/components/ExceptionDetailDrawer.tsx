import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  Flag,
  RotateCcw,
  X,
} from 'lucide-react';
import { operviaClient } from '../services/operviaApi';
import type {
  AnalysisRun,
  ApprovalStatus,
  Department,
  ReviewException,
  TargetWindow,
} from '../types/opervia';
import { SeverityBadge } from './ExceptionQueueCard';

interface ExceptionDetailDrawerProps {
  run: AnalysisRun;
  review: ReviewException | null;
  departments: Department[];
  currentIndex: number;
  totalInList: number;
  onClose: () => void;
  onStep: (delta: -1 | 1) => void;
  onSaveNote: (
    reviewId: string,
    body: string,
    ownerDepartment: Department,
    targetWindow: TargetWindow
  ) => Promise<void>;
  onUpdateApproval: (
    reviewId: string,
    status: ApprovalStatus,
    draftOverrides?: {
      body: string;
      ownerDepartment: Department;
      targetWindow: TargetWindow;
    }
  ) => Promise<void>;
  onExportToast: (message: string) => void;
}

const TARGET_WINDOWS: TargetWindow[] = [
  'Immediate (< 2h)',
  'Same Shift',
  'Within 24h',
  'Weekly Ops Review',
];

export function ExceptionDetailDrawer({
  run,
  review,
  departments,
  currentIndex,
  totalInList,
  onClose,
  onStep,
  onSaveNote,
  onUpdateApproval,
  onExportToast,
}: ExceptionDetailDrawerProps) {
  const [noteBody, setNoteBody] = useState('');
  const [ownerDepartment, setOwnerDepartment] = useState<Department>('Unassigned');
  const [targetWindow, setTargetWindow] = useState<TargetWindow>('Same Shift');
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [drawerError, setDrawerError] = useState<string | null>(null);

  useEffect(() => {
    if (!review) return;
    setNoteBody(review.managementNote.body);
    setOwnerDepartment(review.managementNote.ownerDepartment);
    setTargetWindow(review.managementNote.targetWindow);
    setSavedNotice(false);
    setDrawerError(null);
  }, [review?.id, review?.managementNote.updatedAt]);

  useEffect(() => {
    if (!review) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [review, onClose]);

  const departmentOptions = useMemo(() => {
    if (!review) return departments;
    return [
      ...new Set(
        [review.primaryDepartment, ownerDepartment, ...departments].filter(Boolean)
      ),
    ].sort();
  }, [review, ownerDepartment, departments]);

  if (!review) return null;

  const isDirty =
    noteBody !== review.managementNote.body ||
    ownerDepartment !== review.managementNote.ownerDepartment ||
    targetWindow !== review.managementNote.targetWindow;

  const approvalStatus = review.managementNote.approvalStatus;

  const handleSave = async () => {
    setSaving(true);
    setDrawerError(null);
    try {
      await onSaveNote(review.id, noteBody, ownerDepartment, targetWindow);
      setSavedNotice(true);
      window.setTimeout(() => setSavedNotice(false), 2200);
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not save record note.');
    } finally {
      setSaving(false);
    }
  };

  const handleApproveToggle = async () => {
    setDrawerError(null);
    try {
      await onUpdateApproval(
        review.id,
        approvalStatus === 'approved' ? 'draft' : 'approved',
        isDirty ? { body: noteBody, ownerDepartment, targetWindow } : undefined
      );
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not update record approval.');
    }
  };

  const handleFlagToggle = async () => {
    setDrawerError(null);
    try {
      await onUpdateApproval(
        review.id,
        approvalStatus === 'needs_revision' ? 'draft' : 'needs_revision',
        isDirty ? { body: noteBody, ownerDepartment, targetWindow } : undefined
      );
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Could not update record flag.');
    }
  };

  const handleRecordDownload = async (format: 'md' | 'txt') => {
    setDrawerError(null);
    if (isDirty || approvalStatus !== 'approved') {
      const msg = 'Approve the current record note before exporting.';
      setDrawerError(msg);
      onExportToast(msg);
      return;
    }
    try {
      await operviaClient.downloadRecordNote(
        run.runId,
        review.id,
        review.reviewCode,
        format,
        run.analysisDate
      );
      onExportToast(`Downloaded approved record note (.${format}).`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not download record note.';
      setDrawerError(msg);
      onExportToast(msg);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-label={`Exception details for ${review.reviewCode}`}
    >
      <div
        className="fixed inset-0 bg-[#211827]/45 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-xl h-full bg-[#FCF8F3] border-l border-[#E5DBD0] shadow-2xl flex flex-col">
        {/* Top Bar */}
        <div className="px-6 py-4 border-b border-[#E5DBD0] bg-[#F8F2EB] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono text-[13px] font-semibold tabular-nums text-[#24192B]">
              {review.reviewCode}
            </span>
            <SeverityBadge severity={review.severity} />
            <span className="text-[12px] text-[#7B6C80] font-mono tabular-nums">
              {currentIndex + 1} / {totalInList}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => onStep(-1)}
              aria-label="Previous exception"
              className="p-1.5 rounded-lg border border-[#DDD1C5] bg-[#FCF8F3] text-[#24192B] hover:bg-[#EFE6DC] disabled:opacity-40 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              disabled={currentIndex >= totalInList - 1}
              onClick={() => onStep(1)}
              aria-label="Next exception"
              className="p-1.5 rounded-lg border border-[#DDD1C5] bg-[#FCF8F3] text-[#24192B] hover:bg-[#EFE6DC] disabled:opacity-40 transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close exception detail"
              className="ml-1 p-1.5 rounded-lg text-[#5A4A60] hover:bg-[#EFE6DC] hover:text-[#24192B] transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Headline & Record Metadata */}
          <div>
            <h2
              className="text-[22px] leading-[1.25] font-semibold text-[#24192B]"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {review.headline}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-[#5A4A60]">
              <span>Row {review.operations?.row ?? review.id}</span>
              {review.roomNumber && <span>· Room {review.roomNumber}</span>}
              <span>· {review.primaryDepartment}</span>
            </div>
            {review.operations && (
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[12px] text-[#7B6C80]">
                {review.operations.kind && <span>{review.operations.kind}</span>}
                {review.operations.status && <span>· {review.operations.status}</span>}
                {review.operations.dueDate && <span>· Due {review.operations.dueDate}</span>}
              </div>
            )}
          </div>

          {/* Record Summary */}
          <div className="bg-[#F4ECE3] border border-[#EAE0D4] rounded-xl p-4">
            <div className="text-[11.5px] font-semibold uppercase tracking-[0.05em] text-[#7B6C80] mb-1.5">
              Record summary
            </div>
            <p className="text-[13px] leading-[1.6] text-[#2C2034] font-mono">
              {review.reviewText}
            </p>
          </div>

          {/* Structured Operational Findings */}
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3
                className="text-[17px] font-semibold text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Operational findings
              </h3>
              <span className="font-mono text-[12px] tabular-nums text-[#5A4A60]">
                {review.findings.length}{' '}
                {review.findings.length === 1 ? 'finding' : 'findings'}
              </span>
            </div>

            {review.findings.length === 0 ? (
              <p className="text-[13px] text-[#5A4A60]">
                No operational exceptions flagged on this record.
              </p>
            ) : (
              <ol className="space-y-3.5">
                {review.findings.map((finding, idx) => (
                  <li
                    key={finding.id}
                    className="pb-3.5 border-b border-[#ECE2D7] last:border-b-0 last:pb-0"
                  >
                    <div className="flex items-baseline justify-between gap-2 text-[12.5px]">
                      <div className="flex items-baseline gap-2 min-w-0">
                        <span className="font-mono tabular-nums font-medium text-[#AF864C]">
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span className="font-semibold text-[#24192B]">
                          {finding.category}
                        </span>
                      </div>
                      <span className="text-[#5A4A60] shrink-0">{finding.department}</span>
                    </div>
                    <p className="mt-1 text-[13px] text-[#2C2034] leading-relaxed">
                      {finding.summary}
                    </p>
                    <p className="mt-1 text-[12.5px] text-[#5A4A60] leading-relaxed">
                      <span className="font-semibold text-[#69455C]">Recommended action: </span>
                      {finding.recommendedAction}
                    </p>
                  </li>
                ))}
              </ol>
            )}
          </div>

          {/* Per-Record Follow-Up Note */}
          <div className="pt-4 border-t border-[#E5DBD0]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3
                className="text-[17px] font-semibold text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Record follow-up note
              </h3>
              <span className="text-[12px] font-medium text-[#AF864C]">
                {approvalStatus === 'approved'
                  ? `Approved · ${review.managementNote.approvedBy || 'Duty Manager'}`
                  : approvalStatus === 'needs_revision'
                    ? 'Needs revision'
                    : 'Draft'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
              <div>
                <label
                  htmlFor="record-owner-dept"
                  className="block text-[11.5px] font-medium text-[#5A4A60] mb-1"
                >
                  Department owner
                </label>
                <select
                  id="record-owner-dept"
                  value={ownerDepartment}
                  onChange={(e) => setOwnerDepartment(e.target.value as Department)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13px] text-[#24192B] focus:outline-none focus:border-[#69455C]"
                >
                  {departmentOptions.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="record-target-window"
                  className="block text-[11.5px] font-medium text-[#5A4A60] mb-1"
                >
                  Target window
                </label>
                <select
                  id="record-target-window"
                  value={targetWindow}
                  onChange={(e) => setTargetWindow(e.target.value as TargetWindow)}
                  className="w-full px-3 py-2 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13px] text-[#24192B] focus:outline-none focus:border-[#69455C]"
                >
                  {TARGET_WINDOWS.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between mb-1">
              <label
                htmlFor="record-note-textarea"
                className="text-[11.5px] font-medium text-[#5A4A60]"
              >
                Resolution note
              </label>
              <span className="text-[11.5px] text-[#7B6C80]">
                {savedNotice ? 'Saved' : isDirty ? 'Unsaved changes' : 'Up to date'}
              </span>
            </div>
            <textarea
              id="record-note-textarea"
              rows={4}
              value={noteBody}
              onChange={(e) => setNoteBody(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13px] leading-[1.6] text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15 resize-y"
            />

            {drawerError && (
              <div
                role="alert"
                className="mt-2.5 px-3 py-2 rounded-xl bg-[#F6C8C4]/45 border border-[#E7ADA8] text-[12px] text-[#5B2023]"
              >
                {drawerError}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleApproveToggle}
                  className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-[12.5px] font-medium transition-colors whitespace-nowrap ${
                    approvalStatus === 'approved'
                      ? 'bg-[#EFE6EC] text-[#69455C] border border-[#69455C]/35 hover:bg-[#E7DAE2]'
                      : 'bg-[#69455C] text-[#FDF9F5] hover:bg-[#56374B]'
                  }`}
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>
                    {approvalStatus === 'approved' ? 'Approved (Revoke)' : 'Approve record note'}
                  </span>
                </button>

                <button
                  type="button"
                  disabled={!isDirty || saving}
                  onClick={handleSave}
                  className="px-3.5 py-2 rounded-xl border border-[#D8CBBF] bg-[#FCF8F3] hover:bg-[#F3EAE0] disabled:opacity-45 text-[12.5px] font-medium text-[#24192B] transition-colors whitespace-nowrap"
                >
                  {saving ? 'Saving…' : 'Save'}
                </button>

                {isDirty && (
                  <button
                    type="button"
                    onClick={() => {
                      setNoteBody(review.managementNote.body);
                      setOwnerDepartment(review.managementNote.ownerDepartment);
                      setTargetWindow(review.managementNote.targetWindow);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-[12px] text-[#7B6C80] hover:text-[#24192B]"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Revert</span>
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={handleFlagToggle}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12px] font-medium transition-colors whitespace-nowrap ${
                  approvalStatus === 'needs_revision'
                    ? 'bg-[#F7D7A8]/55 text-[#643F10] border border-[#E5BF87]'
                    : 'text-[#7B6C80] hover:text-[#643F10] hover:bg-[#F4ECE3]'
                }`}
              >
                <Flag className="w-3.5 h-3.5" />
                <span>
                  {approvalStatus === 'needs_revision' ? 'Clear flag' : 'Flag revision'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-6 py-3.5 border-t border-[#E5DBD0] bg-[#F8F2EB] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleRecordDownload('md')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D8CBBF] bg-[#FCF8F3] hover:bg-[#F3EAE0] text-[12.5px] font-medium text-[#24192B] transition-colors"
            >
              <Download className="w-3.5 h-3.5 text-[#69455C]" />
              <span>Download record (.md)</span>
            </button>
            <button
              type="button"
              onClick={() => handleRecordDownload('txt')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#D8CBBF] bg-[#FCF8F3] hover:bg-[#F3EAE0] text-[12.5px] font-medium text-[#5A4A60] transition-colors"
            >
              <span>.txt</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-[12.5px] font-medium text-[#5A4A60] hover:text-[#24192B] hover:bg-[#EFE6DC] transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
