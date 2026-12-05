import { useState } from 'react';
import { ChevronDown, ChevronUp, Terminal } from 'lucide-react';

interface ExecutionLogsPanelProps {
  logs: string[];
  noteSource: string;
}

export function ExecutionLogsPanel({ logs, noteSource }: ExecutionLogsPanelProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <section
      aria-label="Execution logs"
      className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] overflow-hidden"
    >
      <button
        type="button"
        onClick={() => setExpanded((prev) => !prev)}
        aria-expanded={expanded}
        className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left hover:bg-[#F6EFE7]/70 transition-colors"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <Terminal className="w-4 h-4 text-[#AF864C] shrink-0" />
          <span
            className="text-[16px] font-semibold text-[#24192B]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Execution logs
          </span>
          <span className="font-mono text-[11.5px] tabular-nums text-[#7B6C80]">
            ({logs.length} {logs.length === 1 ? 'entry' : 'entries'} · {noteSource})
          </span>
        </div>

        <span className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#69455C] shrink-0">
          <span>{expanded ? 'Hide logs' : 'View logs'}</span>
          {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>

      {expanded && (
        <div className="px-5 sm:px-6 pb-5 pt-1 border-t border-[#ECE2D7]">
          {logs.length === 0 ? (
            <p className="text-[13px] text-[#7B6C80] py-2">No execution log entries recorded yet.</p>
          ) : (
            <ul className="mt-2 rounded-xl bg-[#F4ECE3] border border-[#EAE0D4] p-3.5 space-y-1.5 font-mono text-[12px] leading-relaxed">
              {logs.map((entry, idx) => {
                const isErr = entry.startsWith('ERROR');
                const isWarn = entry.startsWith('WARNING');
                const tone = isErr
                  ? 'text-[#5B2023]'
                  : isWarn
                    ? 'text-[#643F10]'
                    : 'text-[#24192B]';
                return (
                  <li key={idx} className={tone}>
                    {entry}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
