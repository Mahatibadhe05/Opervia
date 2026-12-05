import { DEFAULT_ANALYSIS_DATE, DEFAULT_PROPERTY_NAME } from '../data/syntheticDataset';
import type {
  AnalysisRun,
  AnalysisSetupPayload,
  AnalysisSummary,
  ApprovalUpdatePayload,
  ExecutiveApprovalPayload,
  ExecutiveNoteDraft,
  ExecutiveNoteUpdatePayload,
  ManagementNoteUpdatePayload,
  ReviewException,
} from '../types/opervia';
import { triggerBlobDownload } from '../utils/exportBrief';

export interface OperviaClient {
  loadAnalysisRun(payload?: Partial<AnalysisSetupPayload>): Promise<AnalysisRun>;
  saveManagementNote(run: AnalysisRun, payload: ManagementNoteUpdatePayload): Promise<AnalysisRun>;
  updateApproval(run: AnalysisRun, payload: ApprovalUpdatePayload): Promise<AnalysisRun>;
  saveExecutiveNote(
    runId: string,
    payload: ExecutiveNoteUpdatePayload
  ): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }>;
  updateExecutiveApproval(
    runId: string,
    payload: ExecutiveApprovalPayload
  ): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }>;
  resetExecutiveNote(runId: string): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }>;
  downloadFindingsCsv(runId: string, analysisDate: string): Promise<void>;
  downloadExecutiveNote(runId: string, format: 'md' | 'txt', analysisDate: string): Promise<void>;
  downloadFullBrief(runId: string, analysisDate: string): Promise<void>;
  downloadRecordNote(
    runId: string,
    reviewId: string,
    reviewCode: string,
    format: 'md' | 'txt',
    analysisDate: string
  ): Promise<void>;
  downloadRunJson(runId: string, analysisDate: string): Promise<void>;
}

async function parseJsonOrThrow<T>(response: Response, fallbackMessage: string): Promise<T> {
  let parsed: unknown;
  try {
    parsed = await response.json();
  } catch {
    if (!response.ok) {
      throw new Error(fallbackMessage);
    }
    throw new Error('Unexpected response format from Opervia backend.');
  }
  if (!response.ok) {
    const errObj = parsed as { error?: string };
    throw new Error(errObj?.error || fallbackMessage);
  }
  return parsed as T;
}

function filenameFromDisposition(header: string | null, fallback: string): string {
  if (!header) return fallback;
  const match = /filename="([^"]+)"/i.exec(header);
  return match?.[1] || fallback;
}

export class LocalOperviaClient implements OperviaClient {
  async loadAnalysisRun(payload?: Partial<AnalysisSetupPayload>): Promise<AnalysisRun> {
    const params = new URLSearchParams({
      analysis_date: payload?.analysisDate || DEFAULT_ANALYSIS_DATE,
      property_name: payload?.propertyName?.trim() || DEFAULT_PROPERTY_NAME,
      use_gemini: payload?.useGemini ? 'true' : 'false',
    });
    const file = payload?.file;
    const upload = payload?.sourceMode === 'spreadsheet';
    if (upload && !file) {
      throw new Error('Choose a CSV or XLSX file.');
    }
    if (upload && file) {
      params.set('filename', file.name);
    }

    let response: Response;
    try {
      response = await fetch(
        `/api/v1/analyses/${upload ? 'upload' : 'latest'}?${params.toString()}`,
        upload && file ? { method: 'POST', body: file } : undefined
      );
    } catch {
      throw new Error(
        'Cannot reach the Opervia Python backend on http://127.0.0.1:8765. Start api.py and retry.'
      );
    }

    return parseJsonOrThrow<AnalysisRun>(response, 'Analysis failed.');
  }

  async saveManagementNote(
    run: AnalysisRun,
    payload: ManagementNoteUpdatePayload
  ): Promise<AnalysisRun> {
    const response = await fetch(
      `/api/v1/analyses/${encodeURIComponent(run.runId)}/reviews/${encodeURIComponent(payload.reviewId)}/note`,
      {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          body: payload.body,
          ownerDepartment: payload.ownerDepartment,
          targetWindow: payload.targetWindow,
        }),
      }
    );
    const data = await parseJsonOrThrow<{
      review: ReviewException;
      summary: AnalysisSummary;
      logs: string[];
    }>(response, 'Could not save record note.');
    return {
      ...run,
      reviews: run.reviews.map((r) => (r.id === data.review.id ? data.review : r)),
      summary: data.summary,
      logs: data.logs,
    };
  }

  async updateApproval(run: AnalysisRun, payload: ApprovalUpdatePayload): Promise<AnalysisRun> {
    const response = await fetch(
      `/api/v1/analyses/${encodeURIComponent(run.runId)}/reviews/${encodeURIComponent(payload.reviewId)}/approval`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          approvalStatus: payload.approvalStatus,
          reviewerLabel: payload.reviewerLabel || 'Duty Manager',
          ...(payload.body !== undefined ? { body: payload.body } : {}),
          ...(payload.ownerDepartment !== undefined
            ? { ownerDepartment: payload.ownerDepartment }
            : {}),
          ...(payload.targetWindow !== undefined ? { targetWindow: payload.targetWindow } : {}),
        }),
      }
    );
    const data = await parseJsonOrThrow<{
      review: ReviewException;
      summary: AnalysisSummary;
      logs: string[];
    }>(response, 'Could not update record approval.');
    return {
      ...run,
      reviews: run.reviews.map((r) => (r.id === data.review.id ? data.review : r)),
      summary: data.summary,
      logs: data.logs,
    };
  }

  async saveExecutiveNote(
    runId: string,
    payload: ExecutiveNoteUpdatePayload
  ): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }> {
    const response = await fetch(`/api/v1/analyses/${encodeURIComponent(runId)}/note`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(response, 'Could not save management note draft.');
  }

  async updateExecutiveApproval(
    runId: string,
    payload: ExecutiveApprovalPayload
  ): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }> {
    const response = await fetch(`/api/v1/analyses/${encodeURIComponent(runId)}/note/approval`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return parseJsonOrThrow(response, 'Could not update management note approval.');
  }

  async resetExecutiveNote(
    runId: string
  ): Promise<{ executiveNote: ExecutiveNoteDraft; logs: string[] }> {
    const response = await fetch(`/api/v1/analyses/${encodeURIComponent(runId)}/note/reset`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: '{}',
    });
    return parseJsonOrThrow(response, 'Could not rebuild management note draft.');
  }

  private async _downloadFromApi(url: string, fallbackName: string): Promise<void> {
    const response = await fetch(url);
    if (!response.ok) {
      let message = 'Export failed.';
      try {
        const err = (await response.json()) as { error?: string };
        if (err?.error) message = err.error;
      } catch {
        // Keep default fallback error message.
      }
      throw new Error(message);
    }
    const blob = await response.blob();
    const filename = filenameFromDisposition(
      response.headers.get('Content-Disposition'),
      fallbackName
    );
    triggerBlobDownload(blob, filename);
  }

  async downloadFindingsCsv(runId: string, analysisDate: string): Promise<void> {
    await this._downloadFromApi(
      `/api/v1/analyses/${encodeURIComponent(runId)}/exports/findings.csv`,
      `opervia-${analysisDate}-findings.csv`
    );
  }

  async downloadExecutiveNote(
    runId: string,
    format: 'md' | 'txt',
    analysisDate: string
  ): Promise<void> {
    await this._downloadFromApi(
      `/api/v1/analyses/${encodeURIComponent(runId)}/exports/note?format=${format}`,
      `opervia-management-note-${analysisDate}.${format}`
    );
  }

  async downloadFullBrief(runId: string, analysisDate: string): Promise<void> {
    await this._downloadFromApi(
      `/api/v1/analyses/${encodeURIComponent(runId)}/exports/brief.md`,
      `opervia-${analysisDate}-full-brief.md`
    );
  }

  async downloadRecordNote(
    runId: string,
    reviewId: string,
    reviewCode: string,
    format: 'md' | 'txt',
    analysisDate: string
  ): Promise<void> {
    const safeCode = reviewCode.toLowerCase().replace(/[^a-z0-9_-]+/g, '-') || 'record';
    await this._downloadFromApi(
      `/api/v1/analyses/${encodeURIComponent(runId)}/exports/reviews/${encodeURIComponent(reviewId)}?format=${format}`,
      `opervia-${safeCode}-${analysisDate}.${format}`
    );
  }

  async downloadRunJson(runId: string, analysisDate: string): Promise<void> {
    await this._downloadFromApi(
      `/api/v1/analyses/${encodeURIComponent(runId)}/exports/run.json`,
      `opervia-${analysisDate}-run.json`
    );
  }
}

export const operviaClient: OperviaClient = new LocalOperviaClient();
