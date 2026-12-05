import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Flag,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { operviaClient } from '../services/operviaApi';
import type {
  AnalysisRun,
  ApprovalStatus,
  ExecutiveNoteDraft,
  ExecutiveNoteUpdatePayload,
} from '../types/opervia';
import { formatDisplayDate } from '../utils/exportBrief';

interface ManagementNoteEditorViewProps {
  run: AnalysisRun;
  note: ExecutiveNoteDraft;
  onSaveDraft: (updates: ExecutiveNoteUpdatePayload) => Promise<void>;
  onUpdateStatus: (
    status: ApprovalStatus,
    draftOverrides?: ExecutiveNoteUpdatePayload
  ) => Promise<void>;
  onRegenerateDraft: () => Promise<void>;
  onBackToOverview: () => void;
  onExportToast: (message: string) => void;
}

export function ManagementNoteEditorView({
  run,
  note,
  onSaveDraft,
  onUpdateStatus,
  onRegenerateDraft,
  onBackToOverview,
  onExportToast,
}: ManagementNoteEditorViewProps) {
  const [title, setTitle] = useState(note.title);
  const [preparedBy, setPreparedBy] = useState(note.preparedBy);
  const [summaryPreview, setSummaryPreview] = useState(note.summaryPreview);
  const [body, setBody] = useState(note.body);
  const [copied, setCopied] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  useEffect(() => {
    setTitle(note.title);
    setPreparedBy(note.preparedBy);
    setSummaryPreview(note.summaryPreview);
    setBody(note.body);
  }, [note.title, note.preparedBy, note.summaryPreview, note.body, note.updatedAt]);

  const isDirty =
    title !== note.title ||
    preparedBy !== note.preparedBy ||
    summaryPreview !== note.summaryPreview ||
    body !== note.body;

  const currentPayload: ExecutiveNoteUpdatePayload = {
    title,
    preparedBy,
    summaryPreview,
    body,
  };

  const handleSave = async () => {
    setIsBusy(true);
    try {
      await onSaveDraft(currentPayload);
      onExportToast('Management note draft saved.');
    } catch (err) {
      onExportToast(err instanceof Error ? err.message : 'Could not save draft.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleApproveToggle = async () => {
    setIsBusy(true);
    try {
      const next: ApprovalStatus =
        note.approvalStatus === 'approved' ? 'draft' : 'approved';
      await onUpdateStatus(next, isDirty ? currentPayload : undefined);
    } catch (err) {
      onExportToast(err instanceof Error ? err.message : 'Could not update approval.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRevisionToggle = async () => {
    setIsBusy(true);
    try {
      const next: ApprovalStatus =
        note.approvalStatus === 'needs_revision' ? 'draft' : 'needs_revision';
      await onUpdateStatus(next, isDirty ? currentPayload : undefined);
    } catch (err) {
      onExportToast(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleRegenerate = async () => {
    setIsBusy(true);
    try {
      await onRegenerateDraft();
    } catch (err) {
      onExportToast(err instanceof Error ? err.message : 'Could not rebuild draft.');
    } finally {
      setIsBusy(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(`${title}\n\n${body}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onExportToast('Clipboard access was blocked by the browser.');
    }
  };

  const requireApprovedExport = async (
    exporter: () => Promise<void>,
    successMsg: string
  ) => {
    if (isDirty || note.approvalStatus !== 'approved') {
      onExportToast('Approve the current draft before exporting.');
      return;
    }
    try {
      await exporter();
      onExportToast(successMsg);
    } catch (err) {
      onExportToast(err instanceof Error ? err.message : 'Export blocked.');
    }
  };

  const attentionRecords = run.reviews.filter((r) => r.severity !== 'normal');

  const statusBadge =
    note.approvalStatus === 'approved'
      ? {
          label: `Approved · ${note.approvedBy || 'Duty Manager'}`,
          cls: 'bg-[#EFE6EC] text-[#69455C] border border-[#D8C2D0]',
        }
      : note.approvalStatus === 'needs_revision'
        ? {
            label: 'Revision requested',
            cls: 'bg-[#F7D7A8]/65 text-[#643F10] border border-[#E5BF87]',
          }
        : {
            label: 'Draft · Pending approval',
            cls: 'bg-[#F4ECE3] text-[#5A4A60] border border-[#E2D6C8]',
          };

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <button
              type="button"
              onClick={onBackToOverview}
              className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#69455C] hover:text-[#24192B] mb-2 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to overview</span>
            </button>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1
                className="text-[28px] sm:text-[32px] leading-tight font-semibold text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Management note
              </h1>
              <span
                className={`inline-flex items-center px-3 py-1 rounded-full text-[12px] font-medium ${statusBadge.cls}`}
              >
                {statusBadge.label}
              </span>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-[#F4ECE3] border border-[#E2D6C8] text-[12px] font-medium text-[#5A4A60]">
                Source: {run.noteSource}
              </span>
            </div>
            <p className="mt-1.5 text-[13.5px] text-[#5A4A60]">
              {run.propertyName} · {formatDisplayDate(run.analysisDate)} ·{' '}
              {run.summary.needingAttention} of {run.summary.totalReviews} records need attention (
              {run.summary.criticalCount} Critical, {run.summary.warningCount} Warning,{' '}
              {run.summary.totalFindings} findings · {run.summary.invalidRows}{' '}
              {run.summary.invalidRows === 1 ? 'data error' : 'data errors'})
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!run.runId || isBusy}
              onClick={handleApproveToggle}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-[13.5px] font-medium transition-colors whitespace-nowrap disabled:opacity-55 ${
                note.approvalStatus === 'approved'
                  ? 'bg-[#EFE6EC] text-[#69455C] border border-[#69455C]/35 hover:bg-[#E5D7E0]'
                  : 'bg-[#69455C] text-[#FDF9F5] hover:bg-[#56374B] shadow-[0_2px_8px_rgba(105,69,92,0.2)]'
              }`}
            >
              <Check className="w-4 h-4" />
              <span>
                {note.approvalStatus === 'approved' ? 'Approved (Revoke)' : 'Approve draft'}
              </span>
            </button>

            <button
              type="button"
              disabled={!run.runId || isBusy}
              onClick={handleRevisionToggle}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-[13px] font-medium border transition-colors whitespace-nowrap disabled:opacity-55 ${
                note.approvalStatus === 'needs_revision'
                  ? 'bg-[#F7D7A8]/60 border-[#E5BF87] text-[#643F10]'
                  : 'bg-[#FCF8F3] border-[#D8CBBF] text-[#5A4A60] hover:bg-[#F4ECE3] hover:text-[#24192B]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>
                {note.approvalStatus === 'needs_revision' ? 'Clear flag' : 'Needs revision'}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Editor + Download Sidebar Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Editable Draft Surface */}
        <div className="lg:col-span-8 bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="exec-note-title"
                className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5"
              >
                Note title
              </label>
              <input
                id="exec-note-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[14px] font-medium text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15"
              />
            </div>

            <div>
              <label
                htmlFor="exec-note-author"
                className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5"
              >
                Prepared by
              </label>
              <input
                id="exec-note-author"
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[14px] text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="exec-note-preview"
              className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5"
            >
              Overview card summary
            </label>
            <textarea
              id="exec-note-preview"
              rows={2}
              value={summaryPreview}
              onChange={(e) => setSummaryPreview(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13.5px] leading-[1.55] text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15 resize-y"
            />
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="exec-note-body"
                className="text-[12px] font-semibold text-[#5A4A60]"
              >
                Full management briefing draft
              </label>
              <span className="text-[12px] text-[#7B6C80]">
                {isDirty ? 'Unsaved changes' : 'All changes saved'}
              </span>
            </div>
            <textarea
              id="exec-note-body"
              rows={13}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13.5px] leading-[1.65] text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15 resize-y"
            />
          </div>

          <div className="pt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={!run.runId || !isDirty || isBusy}
                onClick={handleSave}
                className="px-4 py-2 rounded-xl bg-[#69455C] hover:bg-[#56374B] disabled:opacity-45 text-[#FDF9F5] text-[13px] font-medium transition-colors"
              >
                Save draft
              </button>

              {isDirty && (
                <button
                  type="button"
                  onClick={() => {
                    setTitle(note.title);
                    setPreparedBy(note.preparedBy);
                    setSummaryPreview(note.summaryPreview);
                    setBody(note.body);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[12.5px] text-[#5A4A60] hover:bg-[#F3EAE0] hover:text-[#24192B] transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Revert</span>
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={!run.runId || isBusy}
              onClick={handleRegenerate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#DDD1C5] bg-[#FCF8F3] hover:bg-[#F3EAE0] text-[12.5px] font-medium text-[#5A4A60] hover:text-[#24192B] transition-colors"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#AF864C]" />
              <span>Rebuild draft from current exceptions</span>
            </button>
          </div>
        </div>

        {/* Download & Export Controls Column */}
        <aside className="lg:col-span-4 space-y-4">
          <div className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] p-5 space-y-3.5">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-[#AF864C]" />
              <h2
                className="text-[18px] font-semibold text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Download & export
              </h2>
            </div>
            <p className="text-[12.5px] text-[#5A4A60] leading-relaxed">
              Approved management reports require approval of the exact current draft. Raw findings CSV exports are always available for spreadsheet triage.
            </p>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  requireApprovedExport(
                    () => operviaClient.downloadExecutiveNote(run.runId, 'md', run.analysisDate),
                    'Downloaded approved management note (.md).'
                  )
                }
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl bg-[#69455C] hover:bg-[#56374B] text-[#FDF9F5] text-[13px] font-medium transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4" />
                  <span>Download note (.md)</span>
                </span>
                <span className="text-[11px] opacity-80">Approved</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  requireApprovedExport(
                    () => operviaClient.downloadExecutiveNote(run.runId, 'txt', run.analysisDate),
                    'Downloaded approved management note (.txt).'
                  )
                }
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#DDD1C5] bg-[#FCF8F3] hover:bg-[#F4ECE3] text-[#24192B] text-[13px] font-medium transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#69455C]" />
                  <span>Download plain text (.txt)</span>
                </span>
                <span className="text-[11px] text-[#7B6C80]">Approved</span>
              </button>

              <button
                type="button"
                onClick={() =>
                  requireApprovedExport(
                    () => operviaClient.downloadFullBrief(run.runId, run.analysisDate),
                    `Downloaded full brief with ${attentionRecords.length} records (.md).`
                  )
                }
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#DDD1C5] bg-[#FCF8F3] hover:bg-[#F4ECE3] text-[#24192B] text-[13px] font-medium transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#AF864C]" />
                  <span>Full exceptions brief (.md)</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#7B6C80]">
                  {attentionRecords.length}
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await operviaClient.downloadFindingsCsv(run.runId, run.analysisDate);
                    onExportToast(`Downloaded ${run.summary.totalFindings} raw findings as CSV.`);
                  } catch (err) {
                    onExportToast(err instanceof Error ? err.message : 'Could not download CSV.');
                  }
                }}
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#DDD1C5] bg-[#FCF8F3] hover:bg-[#F4ECE3] text-[#24192B] text-[13px] font-medium transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-[#69455C]" />
                  <span>Download raw findings (.csv)</span>
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#7B6C80]">
                  {run.summary.totalFindings}
                </span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  try {
                    await operviaClient.downloadRunJson(run.runId, run.analysisDate);
                    onExportToast('Downloaded complete analysis JSON.');
                  } catch (err) {
                    onExportToast(err instanceof Error ? err.message : 'Could not download JSON.');
                  }
                }}
                className="w-full inline-flex items-center justify-between px-4 py-2.5 rounded-xl border border-[#DDD1C5] bg-[#FCF8F3] hover:bg-[#F4ECE3] text-[#24192B] text-[13px] font-medium transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <FileCode2 className="w-4 h-4 text-[#69455C]" />
                  <span>Download JSON (Python DTO)</span>
                </span>
                <span className="text-[11px] text-[#7B6C80]">API</span>
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#F4ECE3] hover:bg-[#ECE1D5] text-[#24192B] text-[13px] font-medium transition-colors"
              >
                {copied ? (
                  <Check className="w-4 h-4 text-[#AF864C]" />
                ) : (
                  <Copy className="w-4 h-4 text-[#69455C]" />
                )}
                <span>{copied ? 'Copied to clipboard' : 'Copy note text'}</span>
              </button>
            </div>
          </div>

          {/* Snapshot Context Box */}
          <div className="bg-[#F4ECE3] border border-[#E5DBD0] rounded-2xl p-5 text-[12.5px] space-y-2 text-[#5A4A60]">
            <div className="font-semibold text-[#24192B]">Run metrics included</div>
            <div className="flex justify-between">
              <span>Records analyzed</span>
              <span className="font-mono tabular-nums text-[#24192B]">
                {run.summary.totalReviews}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Needing attention</span>
              <span className="font-mono tabular-nums text-[#24192B]">
                {run.summary.needingAttention}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Critical / Warning / Normal</span>
              <span className="font-mono tabular-nums text-[#24192B]">
                {run.summary.criticalCount} / {run.summary.warningCount} / {run.summary.normalCount}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Structured findings</span>
              <span className="font-mono tabular-nums text-[#24192B]">
                {run.summary.totalFindings}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Records with data errors</span>
              <span className="font-mono tabular-nums text-[#24192B]">
                {run.summary.invalidRows}
              </span>
            </div>
            <div className="pt-2 border-t border-[#DFD2C4] text-[11.5px] text-[#7B6C80]">
              Session-scoped in server memory. Edits and approvals do not survive a page refresh or server restart.
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
