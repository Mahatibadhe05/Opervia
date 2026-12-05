import { FileText, Home, List, X } from 'lucide-react';
import type { AnalysisRun } from '../types/opervia';

export type WorkspaceSection = 'overview' | 'queue' | 'note';

interface SidebarProps {
  run: AnalysisRun;
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{
  id: WorkspaceSection;
  label: string;
  icon: typeof Home;
}> = [
  { id: 'overview', label: 'Overview', icon: Home },
  { id: 'queue', label: 'Exception queue', icon: List },
  { id: 'note', label: 'Management note', icon: FileText },
];

export function Sidebar({
  run,
  activeSection,
  onSelectSection,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const sourceCaption =
    run.sourceMode === 'spreadsheet'
      ? run.uploadedFileName || 'Uploaded spreadsheet'
      : 'Synthetic sample (100)';

  const sidebarBody = (
    <div className="flex h-full flex-col bg-[#211827] text-[#F5EDE4] select-none">
      {/* Mobile Close Button */}
      <div className="flex justify-end px-4 pt-3 lg:hidden">
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation"
          className="p-1.5 rounded-lg text-[#D9CCD9] hover:bg-[#32243B] hover:text-white transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Centered Opervia O Monogram & Wordmark */}
      <div className="flex flex-col items-center pt-5 lg:pt-8 pb-8 px-4">
        <button
          type="button"
          onClick={() => {
            onSelectSection('overview');
            onCloseMobile();
          }}
          className="flex flex-col items-center group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] rounded-lg px-2 py-1"
        >
          <span
            aria-hidden="true"
            className="text-[54px] leading-[0.95] font-medium tracking-[-0.02em] text-[#F6EFE7] transition-opacity group-hover:opacity-90"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            O
          </span>
          <span
            className="mt-1.5 text-[23px] leading-none font-medium tracking-[0.01em] text-[#F6EFE7]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Opervia
          </span>
        </button>
      </div>

      {/* Three Primary Destinations */}
      <nav aria-label="Primary navigation" className="px-3.5 space-y-1.5 flex-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl text-[14px] transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] ${
                isActive
                  ? 'bg-[#69455C] text-[#FDF9F5] font-medium shadow-[0_2px_8px_rgba(0,0,0,0.22)]'
                  : 'text-[#EAE1EB]/88 font-normal hover:bg-[#2D2136] hover:text-[#FDF9F5]'
              }`}
            >
              <Icon className="w-[18px] h-[18px] shrink-0 opacity-90" strokeWidth={1.75} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Run Source & Counts Footer */}
      <div className="px-5 py-5 border-t border-white/8 text-[11.5px] leading-[1.45] text-[#B7A9BD]">
        <div className="font-medium text-[#E5D9E6] truncate">{run.propertyName}</div>
        <div className="mt-0.5 text-[#AF864C] truncate">{sourceCaption}</div>
        <div className="mt-1 text-[#9D8FA5] font-mono text-[11px] tabular-nums">
          {run.summary.totalFindings} findings · {run.summary.totalReviews} records
        </div>
        {run.summary.invalidRows > 0 && (
          <div className="mt-0.5 text-[#D6B489] font-mono text-[11px] tabular-nums">
            {run.summary.invalidRows} {run.summary.invalidRows === 1 ? 'data error' : 'data errors'}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      {/* Compact Desktop Aubergine Sidebar */}
      <aside className="hidden lg:block w-[216px] shrink-0 min-h-screen sticky top-0 h-screen">
        {sidebarBody}
      </aside>

      {/* Mobile Collapsible Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-[#211827]/50 backdrop-blur-[1px]"
            onClick={onCloseMobile}
          />
          <div className="relative z-10 w-[240px] max-w-[82vw] h-full shadow-2xl">
            {sidebarBody}
          </div>
        </div>
      )}
    </>
  );
}
