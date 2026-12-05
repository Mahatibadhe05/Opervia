import { useState } from 'react';
import { Upload } from 'lucide-react';
import type { AnalysisRun, SeverityFilter } from '../types/opervia';
import { formatDisplayDate } from '../utils/exportBrief';

const LOBBY_IMAGE_SRC = '/assets/opervia-lobby.svg';

interface OperationsOverviewCardProps {
  run: AnalysisRun;
  activeSeverityFilter: SeverityFilter;
  onOpenUploadModal: () => void;
  onSelectSeverity: (filter: SeverityFilter) => void;
}

export function OperationsOverviewCard({
  run,
  activeSeverityFilter,
  onOpenUploadModal,
  onSelectSeverity,
}: OperationsOverviewCardProps) {
  const [imgError, setImgError] = useState(false);
  const { summary } = run;

  const formattedDate = formatDisplayDate(run.analysisDate);
  const datasetSubtitle =
    run.sourceMode === 'spreadsheet' && run.uploadedFileName
      ? `${run.propertyName} · Uploaded spreadsheet (${run.uploadedFileName}), ${formattedDate}`
      : `${run.propertyName} · Synthetic sample, ${formattedDate}`;

  return (
    <section
      aria-label="Operations overview"
      className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] overflow-hidden"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
        {/* Left Operations Summary Column */}
        <div className="lg:col-span-8 p-5 sm:p-6 lg:pl-7 lg:pr-4 lg:py-6 flex flex-col justify-between gap-5">
          {/* Header Row */}
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="min-w-0">
              <h1
                className="text-[28px] sm:text-[34px] leading-[1.12] font-semibold tracking-[-0.015em] text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                Operations overview
              </h1>
              <p className="mt-1.5 text-[14px] text-[#5A4A60]">{datasetSubtitle}</p>
            </div>

            <button
              type="button"
              onClick={onOpenUploadModal}
              className="inline-flex items-center gap-2.5 px-5 py-2.5 rounded-xl bg-[#69455C] hover:bg-[#56374B] text-[#FDF9F5] text-[13.5px] font-medium shadow-[0_2px_8px_rgba(105,69,92,0.2)] transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF8F3]"
            >
              <Upload className="w-4 h-4 shrink-0" strokeWidth={1.9} />
              <span>Upload spreadsheet</span>
            </button>
          </div>

          {/* Inset Attention & Severity Metrics Strip */}
          <div className="bg-[#F4ECE3] border border-[#ECE1D5] rounded-xl px-5 py-4 flex flex-col md:flex-row md:items-center gap-5">
            {/* Attention Headline Counter */}
            <button
              type="button"
              onClick={() => onSelectSeverity('attention')}
              className="text-left md:pr-5 md:border-r md:border-[#DFD2C4] shrink-0 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69455C] rounded-lg"
            >
              <div className="flex items-baseline gap-1.5">
                <span
                  className="text-[32px] leading-none font-bold tabular-nums text-[#24192B] group-hover:text-[#69455C] transition-colors"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  {summary.needingAttention}
                </span>
                <span
                  className="text-[19px] leading-none font-medium text-[#24192B]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  of {summary.totalReviews} records
                </span>
              </div>
              <div
                className="mt-1 text-[20px] leading-tight font-medium text-[#24192B]"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                need attention
              </div>
              <div className="mt-1.5 text-[11.5px] font-mono tabular-nums text-[#5A4A60]">
                {summary.totalFindings} {summary.totalFindings === 1 ? 'finding' : 'findings'} · {summary.invalidRows}{' '}
                {summary.invalidRows === 1 ? 'record' : 'records'} with data errors
              </div>
            </button>

            {/* Critical / Warning / Normal Soft Badge Columns */}
            <div className="flex-1 grid grid-cols-3 divide-x divide-[#DFD2C4]">
              <button
                type="button"
                onClick={() => onSelectSeverity('critical')}
                aria-pressed={activeSeverityFilter === 'critical'}
                className={`flex flex-col items-center justify-center px-2 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69455C] ${
                  activeSeverityFilter === 'critical'
                    ? 'bg-[#ECE1D6]/80'
                    : 'hover:bg-[#ECE1D6]/45'
                }`}
              >
                <span className="inline-flex items-center justify-center px-3.5 py-1 rounded-lg bg-[#F6C8C4] text-[#5B2023] text-[12.5px] font-medium whitespace-nowrap">
                  Critical
                </span>
                <span
                  className="mt-2 text-[26px] leading-none font-semibold tabular-nums text-[#24192B]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  {summary.criticalCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSeverity('warning')}
                aria-pressed={activeSeverityFilter === 'warning'}
                className={`flex flex-col items-center justify-center px-2 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69455C] ${
                  activeSeverityFilter === 'warning'
                    ? 'bg-[#ECE1D6]/80'
                    : 'hover:bg-[#ECE1D6]/45'
                }`}
              >
                <span className="inline-flex items-center justify-center px-3.5 py-1 rounded-lg bg-[#F7D7A8] text-[#643F10] text-[12.5px] font-medium whitespace-nowrap">
                  Warning
                </span>
                <span
                  className="mt-2 text-[26px] leading-none font-semibold tabular-nums text-[#24192B]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  {summary.warningCount}
                </span>
              </button>

              <button
                type="button"
                onClick={() => onSelectSeverity('normal')}
                aria-pressed={activeSeverityFilter === 'normal'}
                className={`flex flex-col items-center justify-center px-2 py-1 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#69455C] ${
                  activeSeverityFilter === 'normal'
                    ? 'bg-[#ECE1D6]/80'
                    : 'hover:bg-[#ECE1D6]/45'
                }`}
              >
                <span className="inline-flex items-center justify-center px-3.5 py-1 rounded-lg bg-[#DDD6EC] text-[#3E3058] text-[12.5px] font-medium whitespace-nowrap">
                  Normal
                </span>
                <span
                  className="mt-2 text-[26px] leading-none font-semibold tabular-nums text-[#24192B]"
                  style={{ fontFamily: 'var(--font-serif)' }}
                >
                  {summary.normalCount}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Boutique Hotel Lobby Photo with Diagonal Architectural Edge */}
        <div className="lg:col-span-4 relative min-h-[190px] lg:min-h-[228px] bg-gradient-to-br from-[#5B3B2E] via-[#8D6949] to-[#3B2133]">
          {!imgError ? (
            <img
              src={LOBBY_IMAGE_SRC}
              alt="Warm boutique hotel lobby with walnut paneling, brass lighting, cream travertine stone, and plum velvet seating"
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover object-center lobby-diagonal-clip"
            />
          ) : (
            <div className="w-full h-full flex items-end p-5 lobby-diagonal-clip bg-gradient-to-br from-[#3A2434] via-[#6F4D3D] to-[#AF864C]/80 text-[#FDF9F5]">
              <span
                className="text-[14px] font-medium opacity-90"
                style={{ fontFamily: 'var(--font-serif)' }}
              >
                {run.propertyName}
              </span>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
