import { ArrowRight, FileText } from 'lucide-react';
import type { ExecutiveNoteDraft, NoteSource } from '../types/opervia';

interface ManagementNoteCardProps {
  note: ExecutiveNoteDraft;
  noteSource: NoteSource;
  onReviewDraft: () => void;
}

export function ManagementNoteCard({
  note,
  noteSource,
  onReviewDraft,
}: ManagementNoteCardProps) {
  const statusSuffix =
    note.approvalStatus === 'approved'
      ? 'Approved'
      : note.approvalStatus === 'needs_revision'
        ? 'Revision requested'
        : 'Draft';

  const subtitle =
    note.approvalStatus === 'approved'
      ? `Approved by ${note.approvedBy || 'Duty Manager'}.`
      : note.approvalStatus === 'needs_revision'
        ? 'Flagged for manager revision.'
        : 'Draft based on current exceptions.';

  return (
    <section
      aria-label="Management note"
      className="bg-[#FCF8F3] border border-[#E5DBD0] rounded-2xl shadow-[0_2px_12px_rgba(33,24,39,0.04)] p-5 sm:p-6 flex flex-col justify-between h-full"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <h2
            className="text-[24px] sm:text-[26px] leading-[1.15] font-semibold text-[#24192B]"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            Management note
          </h2>
          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-[#F4ECE3] border border-[#E2D6C8] text-[11px] font-medium text-[#5A4A60] whitespace-nowrap mt-1">
            {noteSource}
          </span>
        </div>
        <p className="mt-1 text-[13.5px] text-[#5A4A60]">{subtitle}</p>

        {/* Warm Inset Draft Preview Box */}
        <div className="mt-5 rounded-xl bg-[#F4ECE3] border border-[#EAE0D4] p-5">
          <div className="flex items-center gap-2.5">
            <FileText
              className="w-[19px] h-[19px] shrink-0 text-[#AF864C]"
              strokeWidth={1.9}
            />
            <h3
              className="text-[17px] leading-snug font-semibold text-[#24192B]"
              style={{ fontFamily: 'var(--font-serif)' }}
            >
              {note.title} — {statusSuffix}
            </h3>
          </div>

          <p className="mt-3 text-[13.5px] leading-[1.6] text-[#2C2034]">
            {note.summaryPreview}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onReviewDraft}
        className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 rounded-xl bg-[#69455C] hover:bg-[#56374B] text-[#FDF9F5] text-[14.5px] font-medium shadow-[0_2px_8px_rgba(105,69,92,0.2)] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#AF864C] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FCF8F3]"
      >
        <span>
          {note.approvalStatus === 'approved' ? 'View approved note' : 'Review draft'}
        </span>
        <ArrowRight className="w-4 h-4 shrink-0" />
      </button>
    </section>
  );
}
