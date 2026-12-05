import { useEffect, useRef, useState } from 'react';
import {
  Calendar,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Sparkles,
  Upload,
  X,
} from 'lucide-react';
import { DEFAULT_ANALYSIS_DATE, SAMPLE_UPLOAD_CSV } from '../data/syntheticDataset';
import type { AnalysisRun, AnalysisSetupPayload, DataSourceMode } from '../types/opervia';
import { downloadSampleCsvTemplate } from '../utils/exportBrief';

interface UploadSpreadsheetModalProps {
  open: boolean;
  run: AnalysisRun;
  isLoading: boolean;
  error: string | null;
  onClose: () => void;
  onRunAnalysis: (payload: AnalysisSetupPayload) => Promise<void>;
}

export function UploadSpreadsheetModal({
  open,
  run,
  isLoading,
  error,
  onClose,
  onRunAnalysis,
}: UploadSpreadsheetModalProps) {
  const [sourceMode, setSourceMode] = useState<DataSourceMode>('spreadsheet');
  const [analysisDate, setAnalysisDate] = useState<string>(run.analysisDate);
  const [propertyName, setPropertyName] = useState<string>(run.propertyName);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [useGemini, setUseGemini] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    setAnalysisDate(run.analysisDate);
    setPropertyName(run.propertyName);
    setUseGemini(false);
    setLocalError(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, run.analysisDate, run.propertyName, onClose]);

  if (!open) return null;

  const handleFilePick = (file: File | null) => {
    setLocalError(null);
    if (!file) return;
    setSelectedFile(file);
    setSourceMode('spreadsheet');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    if (sourceMode === 'spreadsheet' && !selectedFile) {
      setLocalError(
        'Choose a CSV or XLSX file to upload, load the 100-row sample CSV, or switch to the synthetic sample dataset.'
      );
      return;
    }

    await onRunAnalysis({
      sourceMode,
      analysisDate: analysisDate || DEFAULT_ANALYSIS_DATE,
      propertyName: propertyName.trim() || run.propertyName,
      file: sourceMode === 'spreadsheet' ? selectedFile : null,
      useGemini: run.geminiConfigured ? useGemini : false,
    });
  };

  const handleQuickDemoCsv = async () => {
    setLocalError(null);
    const demoFile = new File([SAMPLE_UPLOAD_CSV], 'opervia-sample-operations.csv', {
      type: 'text/csv',
    });
    setSelectedFile(demoFile);
    setSourceMode('spreadsheet');
    await onRunAnalysis({
      sourceMode: 'spreadsheet',
      analysisDate: analysisDate || DEFAULT_ANALYSIS_DATE,
      propertyName: propertyName.trim() || run.propertyName,
      file: demoFile,
      useGemini: run.geminiConfigured ? useGemini : false,
    });
  };

  const handleRestoreSynthetic = async () => {
    setLocalError(null);
    setSelectedFile(null);
    setSourceMode('sample');
    await onRunAnalysis({
      sourceMode: 'sample',
      analysisDate: analysisDate || DEFAULT_ANALYSIS_DATE,
      propertyName: propertyName.trim() || run.propertyName,
      useGemini: run.geminiConfigured ? useGemini : false,
    });
  };

  const displayError = localError || error;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Upload spreadsheet and analysis setup"
    >
      <div
        className="fixed inset-0 bg-[#211827]/50 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-xl bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-[#E5DBD0] bg-[#F8F2EB] flex items-start justify-between gap-4">
          <div>
            <h2
              className="text-[23px] font-semibold text-[#24192B] leading-tight"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              Upload spreadsheet & analysis date
            </h2>
            <p className="mt-1 text-[13px] text-[#5A4A60]">
              Load a local CSV or XLSX spreadsheet or adjust the analysis date for the 100-record synthetic dataset.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-1.5 rounded-lg text-[#5A4A60] hover:bg-[#EFE6DC] hover:text-[#24192B] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {/* Source Toggle */}
          <div>
            <span className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5">
              Dataset source
            </span>
            <div className="grid grid-cols-2 p-1 rounded-xl bg-[#EFE6DC] border border-[#E2D6C8]">
              <button
                type="button"
                onClick={() => {
                  setSourceMode('spreadsheet');
                  setLocalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-[13px] font-medium transition-colors ${
                  sourceMode === 'spreadsheet'
                    ? 'bg-[#69455C] text-[#FDF9F5] shadow-sm'
                    : 'text-[#5A4A60] hover:text-[#24192B]'
                }`}
              >
                Upload spreadsheet
              </button>
              <button
                type="button"
                onClick={() => {
                  setSourceMode('sample');
                  setLocalError(null);
                }}
                className={`py-2 px-3 rounded-lg text-[13px] font-medium transition-colors ${
                  sourceMode === 'sample'
                    ? 'bg-[#69455C] text-[#FDF9F5] shadow-sm'
                    : 'text-[#5A4A60] hover:text-[#24192B]'
                }`}
              >
                Synthetic sample (100)
              </button>
            </div>
          </div>

          {/* Date & Property Row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="modal-analysis-date"
                className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5"
              >
                Analysis date
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-[#AF864C] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="modal-analysis-date"
                  type="date"
                  value={analysisDate}
                  onChange={(e) => setAnalysisDate(e.target.value)}
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13px] font-mono tabular-nums text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="modal-property-name"
                className="block text-[12px] font-semibold text-[#5A4A60] mb-1.5"
              >
                Property name
              </label>
              <input
                id="modal-property-name"
                type="text"
                value={propertyName}
                onChange={(e) => setPropertyName(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#F8F2EB] border border-[#DDD1C5] text-[13px] text-[#24192B] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15"
              />
            </div>
          </div>

          {/* File Dropzone */}
          {sourceMode === 'spreadsheet' && (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragging(false);
                handleFilePick(e.dataTransfer.files?.[0] || null);
              }}
              className={`rounded-xl border border-dashed p-5 text-center transition-colors ${
                isDragging
                  ? 'border-[#69455C] bg-[#EFE6EC]/60'
                  : 'border-[#CFC1B4] bg-[#F8F2EB]'
              }`}
            >
              <div className="w-10 h-10 mx-auto rounded-xl bg-[#EFE6DC] flex items-center justify-center text-[#AF864C]">
                {selectedFile ? (
                  <FileSpreadsheet className="w-5 h-5" />
                ) : (
                  <Upload className="w-5 h-5" />
                )}
              </div>

              <p className="mt-2.5 text-[13.5px] font-semibold text-[#24192B] truncate">
                {selectedFile
                  ? selectedFile.name
                  : 'Drop a spreadsheet here or browse local files'}
              </p>
              <p className="mt-1 text-[12px] text-[#7B6C80]">
                {selectedFile
                  ? `${Math.max(1, Math.round(selectedFile.size / 1024))} KB · Ready to upload`
                  : 'Upload a CSV or XLSX using the provided column template.'}
              </p>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,.xlsx,text/csv"
                  onChange={(e) => handleFilePick(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-3.5 py-1.5 rounded-full border border-[#69455C] bg-[#FCF8F3] text-[12.5px] font-medium text-[#24192B] hover:bg-[#69455C] hover:text-[#FDF9F5] transition-colors"
                >
                  Browse file
                </button>
                <button
                  type="button"
                  onClick={handleQuickDemoCsv}
                  disabled={isLoading}
                  className="px-3.5 py-1.5 rounded-full bg-[#EFE6EC] hover:bg-[#E5D7E0] text-[12.5px] font-medium text-[#69455C] transition-colors"
                >
                  Load 100-row sample CSV
                </button>
                <button
                  type="button"
                  onClick={() => downloadSampleCsvTemplate(SAMPLE_UPLOAD_CSV)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[12.5px] font-medium text-[#5A4A60] hover:text-[#24192B] hover:bg-[#EFE6DC] transition-colors"
                >
                  <Download className="w-3.5 h-3.5 text-[#AF864C]" />
                  <span>Template CSV</span>
                </button>
              </div>
            </div>
          )}

          {/* Optional Gemini Prioritization Toggle (Off by Default) */}
          <div className="rounded-xl bg-[#F4ECE3] border border-[#E5DBD0] px-4 py-3">
            <label
              className={`flex items-start gap-3 ${
                run.geminiConfigured ? 'cursor-pointer' : 'cursor-not-allowed opacity-75'
              }`}
            >
              <input
                type="checkbox"
                checked={useGemini}
                disabled={!run.geminiConfigured || isLoading}
                onChange={(e) => setUseGemini(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-[#CFC1B4] text-[#69455C] focus:ring-[#69455C]"
              />
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 text-[13px] font-medium text-[#24192B]">
                  <Sparkles className="w-3.5 h-3.5 text-[#AF864C] shrink-0" />
                  <span>Use Gemini for prioritization</span>
                </div>
                <p className="mt-0.5 text-[11.5px] text-[#5A4A60] leading-snug">
                  {run.geminiConfigured
                    ? 'Off by default. Sends verified category totals and severities only; falls back deterministically on failure.'
                    : 'Unavailable: GEMINI_API_KEY is not configured on the server. Deterministic prioritization will be used.'}
                </p>
              </div>
            </label>
          </div>

          {displayError && (
            <div
              role="alert"
              className="px-4 py-3 rounded-xl bg-[#F6C8C4]/45 border border-[#E7ADA8] text-[12.5px] text-[#5B2023]"
            >
              {displayError}
            </div>
          )}

          {/* Footer Controls */}
          <div className="pt-2 border-t border-[#ECE2D7] flex flex-wrap items-center justify-between gap-3">
            {run.sourceMode === 'spreadsheet' ? (
              <button
                type="button"
                onClick={handleRestoreSynthetic}
                disabled={isLoading}
                className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-[#69455C] hover:underline"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore 100-record sample</span>
              </button>
            ) : (
              <span className="text-[12px] text-[#7B6C80]">
                Session-scoped state · Local Python workflow
              </span>
            )}

            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-[13px] font-medium text-[#5A4A60] hover:bg-[#EFE6DC] transition-colors"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isLoading}
                className="px-5 py-2 rounded-xl bg-[#69455C] hover:bg-[#56374B] disabled:opacity-55 text-[#FDF9F5] text-[13px] font-medium transition-colors"
              >
                {isLoading ? 'Analyzing…' : 'Apply & run'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
