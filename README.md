# Opervia — Hotel Operations Exception & Briefing Agent

Opervia reads hotel operations spreadsheets (`.csv` or `.xlsx`), validates schema and field quality deterministically, flags operational exceptions (`Critical` and `Warning`), computes verified summary metrics, drafts a structured management status note (deterministic by default, with optional Gemini category prioritization), and enforces human approval before exporting management reports.

![Opervia Overview](docs/screenshots/01_overview.png)

## Architecture & Callable Workflow Tools

A Python orchestrator ([opervia/orchestrator.py](opervia/orchestrator.py)) coordinates deterministic tools in fixed order:

1. **Ingestion** ([opervia/ingestion.py](opervia/ingestion.py)): Parses UTF-8 CSV and the first XLSX worksheet (`openpyxl` read-only). Enforces 5 MiB upload size, 32 MiB expanded ZIP size, 10,000 rows, and 64 columns.
2. **Validation** ([opervia/validation.py](opervia/validation.py)): Enforces required columns (`record_id`, `department`, `room_id`, `kind`, `status`, `due_date`, `priority`, `room_status`), strict ISO or native Excel dates, formula-free department text, enum consistency, and case-insensitive ID uniqueness. Invalid rows are flagged and excluded from operational checks.
3. **Exception Detection** ([opervia/exceptions.py](opervia/exceptions.py)): Applies 5 deterministic rules (`overdue_maintenance`, `available_room_maintenance`, `overdue_housekeeping`, `overdue_payment`, `high_priority_incident`).
4. **Metrics** ([opervia/metrics.py](opervia/metrics.py)): Computes row counts, invalid-row counts, highest-severity per-row totals (`Critical`, `Warning`, `Normal`), and category totals locally.
5. **Summarization** ([opervia/summarizer.py](opervia/summarizer.py)): Drafts the Markdown status note locally. Optional Gemini integration ranks verified category keys via strict Pydantic structured output (`NotePlan`, `extra="forbid", strict=True`) and falls back deterministically on missing config or invalid output.
6. **Export & Approval Integrity** ([opervia/export.py](opervia/export.py)): Produces formula-escaped raw findings CSV (`row, record_id, category, severity, detail`) and SHA-256 content-bound approved note exports (`.md` / `.txt`).

The primary interface is a React + TypeScript + Tailwind UI ([frontend-import/Opervia-main](frontend-import/Opervia-main)) served by [api.py](api.py) on `http://127.0.0.1:8765`. A secondary Streamlit interface ([app.py](app.py)) uses the same `opervia/` backend.

## Deterministic Detection vs. Gemini Prioritization

- **Deterministic detection**: All ingestion, validation, rule detection, metrics, and factual note rendering run 100% locally in Python.
- **Optional Gemini prioritization**: Off by default (`use_gemini=false`). When enabled and `GEMINI_API_KEY` is configured on the server, Gemini receives only aggregate `{key, count, severity}` category totals (never raw rows, IDs, dates, or department text). Missing credentials, timeouts, API errors, or schema mismatches trigger deterministic fallback (`noteSource: "Fallback"` vs `"Deterministic"` when disabled).

## Session-Scoped Persistence & Limitations

- Analysis runs, note edits, and approvals live in bounded in-memory server state (`RUN_STORE`, max 32 runs) in [api.py](api.py). No database is used; **refreshing the browser or restarting the server clears edits and approvals** unless exported.
- The included 100-record dataset ([data/sample_operations.csv](data/sample_operations.csv)) is **synthetic** and cycles through 20 scenario templates (plus duplicate IDs on rows 100–101). See [docs/VERIFICATION.md](docs/VERIFICATION.md) for the 38-case independent edge-case and pipeline evaluation suite.

## Installation & Launch

From the repository root (Python 3.11+ and Node.js 20+):

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend-import\Opervia-main
npm ci
npm run build
cd ..\..
.\.venv\Scripts\python.exe api.py
```

Open `http://127.0.0.1:8765/` in your browser (or run [Open-Opervia.cmd](Open-Opervia.cmd)).

- **Frontend dev mode**: Run `.\.venv\Scripts\python.exe api.py` in one terminal and `npm --prefix frontend-import\Opervia-main run dev` in a second terminal.
- **Secondary Streamlit UI**: `.\.venv\Scripts\python.exe -m streamlit run app.py --server.address 127.0.0.1`.
- **Optional Gemini setup**: Copy [.env.example](.env.example) to `.env`, set `GEMINI_API_KEY` (and optionally `GEMINI_MODEL=gemini-3.8-flash`), restart `api.py`, and enable **Use Gemini for prioritization** in the upload modal.

## Verification & Evaluation

```powershell
.\.venv\Scripts\python.exe -m pytest -q
.\.venv\Scripts\python.exe -m scripts.evaluate
```

- **Tests**: 49 passing tests across [tests/test_workflow.py](tests/test_workflow.py) and [tests/test_api.py](tests/test_api.py) (with Gemini calls mocked).
- **Documentation**: [PROJECT_REPORT.md](PROJECT_REPORT.md), [PORTFOLIO.md](PORTFOLIO.md), [docs/WORKFLOW.md](docs/WORKFLOW.md), and [docs/VERIFICATION.md](docs/VERIFICATION.md).

## Licensing & Attribution

See [LICENSING.md](LICENSING.md) for component provenance, Google AI Studio generated-content notices, and third-party dependency licenses (`MIT`, `ISC`, `Apache-2.0`). Uncertain-provenance AI Studio raster images are absent from this repository and its history, replaced by locally authored SVG assets (`public/assets/opervia-lobby.svg`, `public/favicon.svg`). No open-source project license is assigned without owner authorization.
