import { useEffect, useState } from 'react';
import { ArrowRight, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Search, X } from 'lucide-react';
import type {
  AnalysisSummary,
  Department,
  ReviewException,
  Severity,
  SeverityFilter,
} from '../types/opervia';

interface ExceptionQueueCardProps {
  reviews: ReviewException[];
  summary: AnalysisSummary;
  departments: Department[];
  categories: Record<string, number>;
  severityFilter: SeverityFilter;
  departmentFilter: Department | 'All';
  searchQuery: string;
  mode: 'overview' | 'full';
  isLoading: boolean;
  onSeverityChange: (filter: SeverityFilter) => void;
  onDepartmentChange: (dept: Department | 'All') => void;
  onSearchChange: (q: string) => void;
  onReviewRecord: (reviewId: string) => void;
  onOpenFullQueue?: () => void;
  onResetFilters: () => void;
}

export function SeverityBadge({ severity }: { severity: Severity }) {
  if (severity === 'critical') {
    return (
      <span className="inline-flex items-center justify-center min-w-[74px] px-3 py-1 rounded-lg bg-[#F6C8C4] text-[#5B2023] text-[12px] font-medium whitespace-nowrap">
        Critical
      </span>
    );
  }
  if (severity === 'warning') {
    return (
      <span className="inline-flex items-center justify-center min-w-[74px] px-3 py-1 rounded-lg bg-[#F7D7A8] text-[#643F10] text-[12px] font-medium whitespace-nowrap">
        Warning
      </span>
    );
  }
  return (
    <span className="inline-flex items-center justify-center min-w-[74px] px-3 py-1 rounded-lg bg-[#DDD6EC] text-[#3E3058] text-[12px] font-medium whitespace-nowrap">
      Normal
    </span>
  );
}

function formatCategoryLabel(key: string): string {
  const spaced = key.replace(/_/g, ' ');
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function ExceptionQueueCard({
  reviews,
  summary,
  departments,
  categories,
  severityFilter,
  departmentFilter,
  searchQuery,
  mode,
  isLoading,
  onSeverityChange,
  onDepartmentChange,
  onSearchChange,
  onReviewRecord,
  onOpenFullQueue,
  onResetFilters,
}: ExceptionQueueCardProps) {
  const pageSize = mode === 'overview' ? 5 : 15;
  const [page, setPage] = useState(1);
  const [showCategories, setShowCategories] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [severityFilter, departmentFilter, searchQuery, mode, reviews.length]);

  const totalPages = Math.max(1, Math.ceil(reviews.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const visibleRows = reviews.slice(startIdx, startIdx + pageSize);

  const categoryEntries = Object.entries(categories).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0])
  );

  const overviewTabs: Array<{ id: SeverityFilter; label: string }> = [
    { id: 'attention', label: 'All' },
    { id: 'critical', label: 'Critical' },
    { id: 'warning', label: 'Warning' },
  ];

  const fullTabs: Array<{ id: SeverityFilter; label: string; count: number }> = [
    { id: 'attention', label: 'Needs attention', count: summary.needingAttention },
    { id: 'critical', label: 'Critical', count: summary.criticalCount },
    { id: 'warning', label: 'Warning', count: summary.warningCount },
    { id: 'normal', label: 'Normal', count: summary.normalCount },
    { id: 'all', label: 'All records', count: summary.totalReviews },
  ];

  const subtitle =
    severityFilter === 'normal'
      ? `Showing ${reviews.length} normal records without operational exceptions.`
      : severityFilter === 'all'
        ? `Showing all ${reviews.length} analyzed records across ${summary.totalFindings} findings.`
        : 'Records that need your attention.';

  return (
    <section
      aria-label="Exception queue"
      className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] p-5 sm:p-6 flex flex-col"
    >
      {/* Header & Filter Pills */}
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h2
            className="text-[24px] sm:text-[26px] leading-[1.15] font-semibold text-[#24192B]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Exception queue
          </h2>
          <p className="mt-1 text-[13.5px] text-[#5A4A60]">{subtitle}</p>
        </div>

        {/* Severity Filter Controls */}
        <div
          role="tablist"
          aria-label="Severity filters"
          className="flex flex-wrap items-center gap-2 shrink-0"
        >
          {mode === 'overview'
            ? overviewTabs.map((tab) => {
                const isActive = severityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSeverityChange(tab.id)}
                    className={`px-4 py-1.5 rounded-full text-[13px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] ${
                      isActive
                        ? 'bg-[#69455C] text-[#FDF9F5] border border-[#69455C]'
                        : 'bg-[#FCF8F3] text-[#24192B] border border-[#D8CBBF] hover:border-[#69455C] hover:bg-[#F5EDE4]'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })
            : fullTabs.map((tab) => {
                const isActive = severityFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => onSeverityChange(tab.id)}
                    className={`px-3.5 py-1.5 rounded-full text-[12.5px] font-medium transition-colors whitespace-nowrap inline-flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] ${
                      isActive
                        ? 'bg-[#69455C] text-[#FDF9F5] border border-[#69455C]'
                        : 'bg-[#FCF8F3] text-[#24192B] border border-[#D8CBBF] hover:border-[#69455C] hover:bg-[#F5EDE4]'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span
                      className={`font-mono text-[11px] tabular-nums ${
                        isActive ? 'text-[#F5E9F0]' : 'text-[#7B6C80]'
                      }`}
                    >
                      {tab.count}
                    </span>
                  </button>
                );
              })}

          {mode === 'overview' && severityFilter === 'normal' && (
            <button
              type="button"
              onClick={() => onSeverityChange('attention')}
              className="px-3.5 py-1.5 rounded-full text-[12.5px] font-medium bg-[#DDD6EC] text-[#3E3058] border border-[#C6BCE0] whitespace-nowrap"
            >
              Normal ×
            </button>
          )}
        </div>
      </div>

      {/* Full Queue Search & Department Controls */}
      {mode === 'full' && (
        <div className="mb-4 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[#7B6C80] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Search record ID, room, department, kind, or exception…"
              aria-label="Search exception queue"
              className="w-full pl-9 pr-8 py-2 rounded-xl bg-[#F8F2EB] border border-[#E0D5C8] text-[13px] text-[#24192B] placeholder:text-[#8E7F93] focus:outline-none focus:border-[#69455C] focus:ring-2 focus:ring-[#69455C]/15"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#7B6C80] hover:text-[#24192B]"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <select
            aria-label="Filter by department"
            value={departmentFilter}
            onChange={(e) => onDepartmentChange(e.target.value as Department | 'All')}
            className="px-3 py-2 rounded-xl bg-[#F8F2EB] border border-[#E0D5C8] text-[13px] text-[#24192B] focus:outline-none focus:border-[#69455C]"
          >
            {['All', ...departments.filter((dept) => dept !== 'All')].map((dept) => (
              <option key={dept} value={dept}>
                {dept === 'All' ? 'All departments' : dept}
              </option>
            ))}
          </select>
        </div>
      )}

      {/* Queue Table */}
      <div className="overflow-x-auto -mx-2 px-2">
        <table className="w-full text-left border-collapse min-w-[540px]">
          <thead>
            <tr className="border-b border-[#E5DBD0] text-[11px] font-semibold tracking-[0.06em] uppercase text-[#5A4A60]">
              <th className="py-2.5 pr-3 w-[108px] whitespace-nowrap">Record ID</th>
              <th className="py-2.5 px-3">Exception</th>
              <th className="py-2.5 px-3 w-[112px] text-center whitespace-nowrap">Severity</th>
              <th className="py-2.5 pl-3 w-[104px] text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#ECE3D9]">
            {isLoading ? (
              Array.from({ length: 4 }).map((_, idx) => (
                <tr key={idx} className="animate-pulse">
                  <td className="py-3.5 pr-3">
                    <div className="h-4 w-20 rounded bg-[#ECE2D6]" />
                  </td>
                  <td className="py-3.5 px-3 space-y-1.5">
                    <div className="h-4 w-56 rounded bg-[#E7DCD0]" />
                    <div className="h-3 w-72 rounded bg-[#F1E8DD]" />
                  </td>
                  <td className="py-3.5 px-3 text-center">
                    <div className="h-6 w-16 mx-auto rounded-lg bg-[#ECE2D6]" />
                  </td>
                  <td className="py-3.5 pl-3 text-right">
                    <div className="h-8 w-20 ml-auto rounded-full bg-[#ECE2D6]" />
                  </td>
                </tr>
              ))
            ) : visibleRows.length === 0 ? (
              <tr>
                <td colSpan={4} className="py-12 text-center">
                  <p
                    className="text-[16px] font-medium text-[#24192B]"
                    style={{ fontFamily: 'var(--font-serif)' }}
                  >
                    No matching records found
                  </p>
                  <p className="mt-1 text-[13px] text-[#7B6C80]">
                    Try another severity filter or clear your search criteria.
                  </p>
                  <button
                    type="button"
                    onClick={onResetFilters}
                    className="mt-3.5 px-4 py-1.5 rounded-full border border-[#69455C] text-[12.5px] font-medium text-[#69455C] hover:bg-[#69455C] hover:text-[#FDF9F5] transition-colors"
                  >
                    Reset filters
                  </button>
                </td>
              </tr>
            ) : (
              visibleRows.map((record) => {
                const subline =
                  record.findings.length > 0
                    ? `${record.roomNumber ? `Room ${record.roomNumber} · ` : ''}${record.findings[0].summary}`
                    : `${record.roomNumber ? `Room ${record.roomNumber} · ` : ''}${record.primaryDepartment}`;

                return (
                  <tr
                    key={record.id}
                    className="group hover:bg-[#F6EFE7]/75 transition-colors align-middle"
                  >
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <span className="font-mono text-[13px] font-medium tabular-nums text-[#24192B]">
                        {record.reviewCode}
                      </span>
                    </td>

                    <td className="py-3.5 px-3 min-w-0">
                      <div className="text-[14px] font-semibold text-[#24192B] leading-snug line-clamp-1">
                        {record.headline}
                      </div>
                      <div className="mt-0.5 text-[12.5px] text-[#5A4A60] leading-snug line-clamp-1">
                        {subline}
                      </div>
                    </td>

                    <td className="py-3.5 px-3 text-center whitespace-nowrap">
                      <SeverityBadge severity={record.severity} />
                    </td>

                    <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onReviewRecord(record.id)}
                        className="px-4 py-1.5 rounded-full border border-[#69455C]/65 bg-[#FCF8F3] text-[#24192B] text-[12.5px] font-medium hover:bg-[#69455C] hover:text-[#FDF9F5] hover:border-[#69455C] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C]"
                      >
                        Review
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Category Breakdown (Backend Results) */}
      {categoryEntries.length > 0 && (
        <div className="mt-4 pt-3 border-t border-[#ECE3D9]">
          <button
            type="button"
            onClick={() => setShowCategories((prev) => !prev)}
            aria-expanded={showCategories}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[#5A4A60] hover:text-[#24192B] transition-colors"
          >
            <span>Category breakdown ({categoryEntries.length})</span>
            {showCategories ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {showCategories && (
            <div className="mt-2.5 flex flex-wrap gap-2">
              {categoryEntries.map(([key, count]) => (
                <span
                  key={key}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-[#F4ECE3] border border-[#E5DBD0] text-[12px] text-[#24192B]"
                >
                  <span>{formatCategoryLabel(key)}</span>
                  <span className="font-mono font-semibold tabular-nums text-[#69455C]">
                    {count}
                  </span>
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Pagination & Full Queue Footer */}
      {reviews.length > 0 && (
        <div className="mt-4 pt-3.5 border-t border-[#ECE3D9] flex flex-wrap items-center justify-between gap-3 text-[12.5px] text-[#5A4A60]">
          <span className="font-mono tabular-nums text-[12px]">
            Showing {startIdx + 1}–{Math.min(startIdx + pageSize, reviews.length)} of{' '}
            {reviews.length} · {summary.totalFindings} findings
          </span>

          <div className="flex items-center gap-2">
            {totalPages > 1 && (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  aria-label="Previous page"
                  className="p-1.5 rounded-lg border border-[#DDD1C5] text-[#24192B] hover:bg-[#F3EAE0] disabled:opacity-40 transition-colors"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <span className="px-2 font-mono text-[12px] tabular-nums text-[#24192B]">
                  {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  aria-label="Next page"
                  className="p-1.5 rounded-lg border border-[#DDD1C5] text-[#24192B] hover:bg-[#F3EAE0] disabled:opacity-40 transition-colors"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {mode === 'overview' && onOpenFullQueue && (
              <button
                type="button"
                onClick={onOpenFullQueue}
                className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#69455C] hover:text-[#24192B] transition-colors whitespace-nowrap ml-1"
              >
                <span>View full queue</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
