[README.md](https://github.com/user-attachments/files/35909828/README.md)
# Opervia — Hotel Operations Exception & Briefing Agent

**Opervia** is an AI-assisted spreadsheet workflow automation agent built as an AI engineering internship portfolio project. It validates hotel operations records, flags exceptions, computes verified metrics, drafts management status notes, and requires human approval before exporting reports.

> **Disclaimer:** Opervia is a student portfolio prototype. Its included datasets are synthetic and its evaluation results do not establish performance on real hotel operations. Gemini is optional; operational decisions and factual counts are computed locally.

![Opervia Overview](docs/screenshots/01_overview.png)

---

## 1. Problem Statement & Overview

Hotel operations teams need to review maintenance, housekeeping, payment and incident records across spreadsheets. Manual checking can overlook overdue tasks, inconsistent room statuses and invalid data. Unverified AI-generated summaries can also introduce incorrect counts or priorities.

Opervia addresses this with a fixed-order, tool-using Python workflow. Deterministic rules identify exceptions and calculate metrics; optional Gemini structured output prioritizes verified exception categories without changing the underlying findings. A human reviews and approves the management note before export.

---

## 2. Key Features

- **Spreadsheet ingestion:** UTF-8 CSV and XLSX (first worksheet), with bounded upload and parsing limits.
- **Data quality validation:** Required columns, strict dates, enum consistency and case-insensitive record ID uniqueness; invalid rows are flagged and excluded from operational checks.
- **Exception queue:** Critical and Warning findings, searchable records, filters and individual detail views.
- **Verified operations dashboard:** Row-level severity, category totals and data quality metrics computed locally.
- **Structured management briefing:** Deterministic note generation with optional Gemini category prioritization and strict `NotePlan` validation.
- **Human approval:** Server-side, content-bound approval for management and individual record notes; edits invalidate approval.
- **Safe exports and execution logs:** Formula-escaped findings CSV, approved Markdown/TXT reports, and visible workflow status and fallback information.
- **Offline operation:** The deterministic workflow runs without a Gemini API key.

---

## 3. Technology Stack

| Layer | Technologies Used |
| :--- | :--- |
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, Lucide icons |
| **Backend API** | Python, standard-library HTTP bridge (`api.py`) |
| **Spreadsheet Processing** | Python CSV processing, pandas, openpyxl (read-only XLSX) |
| **Validation & Structured Output** | Pydantic, deterministic validation and exception rules |
| **AI Integration** | Google Gen AI SDK, `gemini-3.8-flash` (model used in successful live verification) |
| **State & Approval** | Bounded in-memory `RUN_STORE`, SHA-256 content-bound approval |
| **Secondary Interface** | Streamlit (`app.py`) |
| **Testing & Build** | pytest, TypeScript type checking, Vite production build |

---

## 4. System Architecture & Data Flow

```mermaid
flowchart TD
    User[Operations Manager] --> UI[React and TypeScript UI]
    UI <--> API[Python HTTP API]
    API --> O[Workflow Orchestrator]
    O --> I[CSV or XLSX Ingestion]
    I --> V[Schema and Field Validation]
    V --> E[Deterministic Exception Detection]
    V --> M[Verified Metrics]
    E --> M
    M --> S[Status Note Generator]
    M --> G[Optional Gemini Category Prioritization]
    G --> P[Strict NotePlan Validation]
    P -->|Valid plan| S
    P -->|Failure or invalid plan| S
    E --> C[Formula-escaped Findings CSV]
    S --> H[Human Review and Approval]
    H --> X[Approved Markdown or TXT Export]
```

### Callable Workflow Tools

The [Python orchestrator](opervia/orchestrator.py) coordinates the workflow in fixed order:

| Tool | Responsibility |
| :--- | :--- |
| [Ingestion](opervia/ingestion.py) | Parse CSV/XLSX; enforce 5 MiB upload, 32 MiB expanded ZIP, 10,000 rows and 64 columns. |
| [Validation](opervia/validation.py) | Validate required columns, ISO/native Excel dates, formula-free department text, enum consistency and unique IDs. |
| [Exception detection](opervia/exceptions.py) | Apply five deterministic operational rules. |
| [Metrics](opervia/metrics.py) | Compute row counts, invalid-row counts, highest-severity row totals and category totals. |
| [Summarization](opervia/summarizer.py) | Render factual Markdown locally; optionally rank category keys using Gemini and strict Pydantic validation. |
| [Export](opervia/export.py) | Produce formula-escaped findings CSV and content-bound approved note exports. |

### Gemini Decision Flow

```mermaid
flowchart TD
    A[Verified Category Totals] --> B{Gemini enabled?}
    B -->|No| C[Deterministic Mode]
    B -->|Yes| D{API key configured?}
    D -->|No| F[Deterministic Fallback]
    D -->|Yes| E[Send only key count severity aggregates]
    E --> G{API success and valid NotePlan?}
    G -->|Yes| H[Gemini-assisted Mode]
    G -->|No| F
    C --> N[Locally Rendered Factual Note]
    F --> N
    H --> N
    N --> R[Human Review]
    R --> Q{Approved exact content?}
    Q -->|Yes| X[Report Export]
    Q -->|No| R
```

Gemini never determines exception counts or receives raw spreadsheet rows. Its role is limited to category prioritization. `NotePlan` uses strict validation (`extra="forbid"`, `strict=True`).

---

## 5. Spreadsheet Schema & Exception Rules

Required columns: `record_id`, `department`, `room_id`, `kind`, `status`, `due_date`, `priority`, `room_status`.

| Rule key | Operational concern |
| :--- | :--- |
| `overdue_maintenance` | Overdue maintenance work |
| `available_room_maintenance` | Available-room status conflicting with maintenance |
| `overdue_housekeeping` | Overdue housekeeping work |
| `overdue_payment` | Overdue payment |
| `high_priority_incident` | High-priority incident |

Data validation findings are separate from these operational checks. A row can have multiple findings; row-level severity totals use the highest severity for each row. See [workflow documentation](docs/WORKFLOW.md) for implementation details.

---

## 6. Installation & Local Setup

### Prerequisites

- Python 3.11+ and Node.js 20+ with npm
- Optional Google AI Studio Gemini API key (not required for deterministic operation)

### Step-by-Step Setup (Windows PowerShell)

From the repository root:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
cd frontend-import\Opervia-main
npm ci
npm run build
cd ..\..
.\.venv\Scripts\python.exe api.py
```

Open `http://127.0.0.1:8765/` or use [Open-Opervia.cmd](Open-Opervia.cmd).

### Optional Gemini Configuration

```powershell
Copy-Item .env.example .env
```

Set the following values in `.env` using a valid key. Never commit or share the key.

```env
GEMINI_API_KEY=YOUR_GEMINI_API_KEY
GEMINI_MODEL=gemini-3.8-flash
```

Restart `api.py` and enable **Use Gemini for prioritization** in the upload modal. Model availability and quotas may change; use an available compatible model if needed.

### Verified Commands

| Command | Purpose |
| :--- | :--- |
| `.\.venv\Scripts\python.exe api.py` | Start primary application on localhost port 8765 |
| `npm --prefix frontend-import/Opervia-main run dev` | Start frontend development server alongside the API |
| `.\.venv\Scripts\python.exe -m streamlit run app.py --server.address 127.0.0.1` | Start secondary Streamlit interface |
| `.\.venv\Scripts\python.exe -m pytest -q` | Run automated workflow and API tests |
| `.\.venv\Scripts\python.exe -m scripts.evaluate` | Run ground-truth evaluation |
| `npm --prefix frontend-import/Opervia-main run build` | Build production frontend |

---

## 7. Dataset Statistics

| Dataset | Records | Purpose |
| :--- | ---: | :--- |
| [Baseline operations](data/sample_operations.csv) | 100 | Synthetic operational scenarios |
| [Baseline ground truth](data/ground_truth.csv) | — | Expected baseline findings |
| [Edge-case operations](data/edge_cases_operations.csv) | 32 | Independent edge-case evaluation |
| [Edge-case ground truth](data/edge_cases_ground_truth.csv) | — | Expected edge-case findings |
| **Total evaluated operations** | **132** | Synthetic benchmark records |

### Baseline Operations Breakdown

| Metric | Count |
| :--- | ---: |
| Total records | 100 |
| Critical | 20 |
| Warning | 36 |
| Normal | 44 |
| Records needing attention | 56 |
| Total findings | 67 |
| Invalid rows | 21 |

Invalid rows and findings are not additional mutually exclusive severity groups. The baseline cycles through 20 scenario templates; the independent edge-case suite extends coverage beyond that repeated fixture.

---

## 8. Evaluation Methodology & Transparent Results

The [evaluation script](scripts/evaluate.py) compares detected exceptions against separate ground-truth fixtures using a fixed analysis date of `2026-12-05`. Row-level evaluation checks whether a record is flagged; label-level evaluation checks the expected row/category findings.

### A. Ground-Truth Evaluation

| Dataset / Level | TP | FP | FN | TN | Precision | Recall | F1 |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Baseline — row | 56 | 0 | 0 | 44 | 1.000 | 1.000 | 1.000 |
| Baseline — label | 67 | 0 | 0 | 1433 | 1.000 | 1.000 | 1.000 |
| Edge cases — row | 22 | 0 | 0 | 10 | 1.000 | 1.000 | 1.000 |
| Edge cases — label | 23 | 0 | 0 | 457 | 1.000 | 1.000 | 1.000 |

> These scores measure deterministic detection on the supplied synthetic fixtures only. They do not measure real-world hotel accuracy or Gemini generation accuracy.

### B. Engineering Verification

| Check | Recorded result |
| :--- | :--- |
| Automated workflow and API tests | **49/49 passed** (Gemini mocked) |
| Independent pipeline/error-handling checks | **6/6 passed** |
| TypeScript type check | Passed |
| Vite production build | Passed |
| Isolated snapshot verification | `npm ci`, build, `pip check`, localhost API startup and deterministic workflow passed without `.env` |

### C. Controlled Live Gemini Verification & Engineering Improvements

- An initial live attempt fell back safely; its precise failure cause was not retained by the original exception handler.
- Integration hardening added sanitized failure classification, explicit no-retry behavior, a 15-second timeout, a compatible response schema and strict local validation.
- A subsequent request using `gemini-2.5-flash` returned `HTTP 404 NOT_FOUND`. Fallback preserved all deterministic counts; the failure was recorded rather than hidden.
- After model discovery, a controlled live request using `gemini-3.8-flash` succeeded (`HTTP 200 OK`, `noteSource: "Gemini-assisted"`). Strict `NotePlan` validation passed, Critical categories remained first, and all deterministic counts remained unchanged.
- Server-side approval enforcement, formula-safe exports, upload validation and frontend error states were strengthened during development.

See [VERIFICATION.md](docs/VERIFICATION.md) and [PROJECT_REPORT.md](PROJECT_REPORT.md) for detailed evidence. The reported live checks used free-tier access with zero expenditure; this is not a guarantee of future pricing or availability.

---

## 9. Known Limitations

- **Synthetic evaluation:** The baseline repeats scenario templates; neither fixture represents production hotel traffic.
- **Rule coverage:** Detection is limited to implemented validation and operational rules, not arbitrary business policies.
- **Session-scoped state:** `RUN_STORE` holds up to 32 runs in server RAM. Edits and approvals are not durable across browser refreshes or server restarts unless exported.
- **Spreadsheet scope:** XLSX ingestion uses the first worksheet; input size and dimensions are bounded.
- **External AI availability:** Optional Gemini prioritization depends on credentials, model availability and quota; deterministic fallback remains available.
- **Local prototype:** The application is intended for localhost demonstration, not a production multi-user deployment.

---

## 10. Responsible AI, Security & Human Approval

- **Data minimization:** Gemini receives only aggregate `{key, count, severity}` category totals, never raw records, IDs, dates or department text.
- **Server-side secrets:** `GEMINI_API_KEY` is configured in the ignored root `.env`; no real key is required in the frontend.
- **Deterministic facts:** AI prioritization cannot replace locally calculated metrics or operational findings.
- **Honest failure modes:** Deterministic, Gemini-assisted and Fallback sources are distinguished; sanitized logs avoid exposing credentials.
- **Human approval:** Management and record note exports require server-verified approval bound to the exact content and analysis run. Edits invalidate approval. Raw findings CSV is a separate export.
- **Safe spreadsheet exports:** Findings CSV uses formula escaping and the fields `row, record_id, category, severity, detail`.
- **Repository hygiene:** Real `.env` files, virtual environments, node_modules, generated builds and rollback archives are excluded from publication.

---

## 11. Screenshots

All eight screenshots are stored in [`docs/screenshots/`](docs/screenshots/):

| Interface | Evidence |
| :--- | :--- |
| Operations overview | [01_overview.png](docs/screenshots/01_overview.png) |
| Spreadsheet upload and Gemini opt-in | [02_upload_modal.png](docs/screenshots/02_upload_modal.png) |
| Exception queue | [03_exception_queue.png](docs/screenshots/03_exception_queue.png) |
| Individual exception details | [04_exception_detail_drawer.png](docs/screenshots/04_exception_detail_drawer.png) |
| Management note and approval | [05_management_note.png](docs/screenshots/05_management_note.png) |
| Backend error handling | [06_backend_error_banner.png](docs/screenshots/06_backend_error_banner.png) |
| Verified Gemini fallback | [07_gemini_fallback.png](docs/screenshots/07_gemini_fallback.png) |
| Successful Gemini-assisted mode | [08_gemini_assisted.png](docs/screenshots/08_gemini_assisted.png) |

| Exception Review | Management Briefing |
| :---: | :---: |
| ![Exception queue](docs/screenshots/03_exception_queue.png) | ![Management note](docs/screenshots/05_management_note.png) |

![Successful Gemini-assisted verification](docs/screenshots/08_gemini_assisted.png)

---

## 12. Additional Documentation

- [Project Engineering Report](PROJECT_REPORT.md) — problem, approach, failures, measurements and limitations.
- [Portfolio Summary](PORTFOLIO.md) — internship deliverables and two-minute demo outline.
- [Workflow Documentation](docs/WORKFLOW.md) — workflow and tool responsibilities.
- [Verification Evidence](docs/VERIFICATION.md) — tests, evaluation and live verification.
- [Licensing and Attribution](LICENSING.md) — asset provenance and third-party dependencies.

---

## 13. Licensing & Attribution

See [LICENSING.md](LICENSING.md) for component provenance, Google AI Studio generated-content notices and third-party dependency licenses (MIT, ISC, Apache-2.0). Uncertain-provenance AI Studio raster images were replaced with locally authored SVG assets and are absent from the clean publication history. No open-source project license is assigned without owner authorization.
