# Opervia Project Report

## Problem & Solution

Operations teams receive daily spreadsheets containing mixed maintenance, housekeeping, payment, and incident records alongside formatting errors. Manually auditing every row delays escalation of critical room-readiness or safety issues.

Opervia solves this with a hybrid workflow: deterministic Python tools handle ingestion, data-quality validation, exception detection, and metric aggregation, while an optional Gemini step ranks verified issue categories for a human-reviewed status briefing.

## Architecture & Tool Pipeline

| Stage / Tool | Module | Responsibility |
|---|---|---|
| Ingestion | [opervia/ingestion.py](opervia/ingestion.py) | Reads UTF-8 CSV and first XLSX sheet; enforces 5 MiB file, 32 MiB expanded ZIP, 10,000-row, and 64-column limits. |
| Validation | [opervia/validation.py](opervia/validation.py) | Enforces required columns, field syntax, enum compatibility, non-formula departments, ISO/Excel dates, and case-insensitive ID uniqueness. |
| Detection | [opervia/exceptions.py](opervia/exceptions.py) | Evaluates 5 deterministic rules and emits independent `Finding` records (`Critical` or `Warning`). |
| Metrics | [opervia/metrics.py](opervia/metrics.py) | Computes total rows, valid/invalid rows, affected rows, highest-severity breakdown, and category counts. |
| Summarization | [opervia/summarizer.py](opervia/summarizer.py) | Generates structured Markdown briefing; optionally invokes Gemini (`NotePlan` Pydantic schema, `extra="forbid", strict=True`) on aggregate category counts only. |
| Export & Approval | [opervia/export.py](opervia/export.py), [api.py](api.py) | Formula-escaped raw findings CSV (`row, record_id, category, severity, detail`) and SHA-256 hash-bound approved `.md`/`.txt` exports. |

## Structured Output & Error Handling

- **Structured AI output**: `NotePlan` enforces `strict=True`, `extra="forbid"`, and an exact set/length check against supplied category keys (`set(plan.order) == set(order)`).
- **Error handling**: Missing headers, corrupt workbooks, unsupported extensions, invalid dates, oversized payloads (`413`), malformed JSON (`400`), and unapproved export requests (`409`) return sanitized JSON errors without stack traces or credentials. Static serving rejects traversal, backslashes, drive colons, and hidden dotfiles (`403`).
- **Offline fallback**: Distinguishes `"Deterministic"` (Gemini disabled or zero findings) from `"Fallback"` (attempted Gemini call failed or returned invalid JSON/categories).

## Evaluation Methodology & Results

Evaluation runs on fixed analysis date `2026-12-05` without modifying expected labels to match code:

1. **Synthetic 100-row baseline** ([data/sample_operations.csv](data/sample_operations.csv), [data/ground_truth.csv](data/ground_truth.csv)): Cycles 20 manually annotated scenarios plus duplicate IDs on rows 100–101. Demonstrates rule reproducibility, not real-world generalization.
2. **Independent 32-row edge-case suite** ([data/edge_cases_operations.csv](data/edge_cases_operations.csv), [data/edge_cases_ground_truth.csv](data/edge_cases_ground_truth.csv)) + **6 pipeline cases**: Distinct cases covering normal records, boundary dates (`due == 2026-12-05` vs `< 2026-12-05`), overlapping exceptions, all 10 data-quality error types, malformed files, mocked AI failures, and approval invalidation.

| Suite | Row TP / FP / FN / TN | Row P / R / F1 | Label TP / FP / FN / TN | Label P / R / F1 |
|---|---:|---:|---:|---:|
| Baseline (100 rows) | 56 / 0 / 0 / 44 | 1.000 / 1.000 / 1.000 | 67 / 0 / 0 / 1433 | 1.000 / 1.000 / 1.000 |
| Edge cases (32 rows) | 22 / 0 / 0 / 10 | 1.000 / 1.000 / 1.000 | 23 / 0 / 0 / 457 | 1.000 / 1.000 / 1.000 |
| Pipeline checks (6 cases) | — | 6 / 6 passed | — | 0 failed |

- **Automated tests**: `49` passed (`0` failed) via `pytest` (`42` in `tests/test_workflow.py`, `7` in `tests/test_api.py`; Gemini mocked).

## Failure Cases & Limitations

- **Single-sheet scope**: Evaluates only the first worksheet and does not join PMS, billing, or maintenance databases.
- **Session-scoped state**: `RUN_STORE` holds up to 32 runs in server RAM; browser refreshes or server restarts clear edits and approvals.
- **Live Gemini verification**: Initial Free-tier test against deprecated `gemini-2.5-flash` returned `HTTP 404 NOT_FOUND` and triggered clean `Fallback` mode (`no retries`). After updating `.env`, `.env.example`, and `opervia/summarizer.py` to active Free-tier model `gemini-3.8-flash` (verified via `models.list()` and official docs), one authorized live UI request (`use_gemini=true`) on `data/sample_operations.csv` **succeeded** (`noteSource: "Gemini-assisted"`, log: `"INFO | Validated Gemini prioritization."`), passed strict `NotePlan` validation, semantically prioritized categories while keeping Critical items first, and preserved all deterministic counts (`56` needing attention, `67` findings, `21` invalid rows).
- **Fresh-installation reproducibility**: Verified by extracting `git archive HEAD` into an isolated temporary directory without `.env` (`npm ci`, `vite build`, `pip check`, and `api.py` returning `200 OK` in `Deterministic` mode).
- **Licensing & provenance**: See [LICENSING.md](LICENSING.md). Uncertain-provenance AI Studio raster images were replaced by locally authored SVG assets and are absent from this repository and its history; all npm dependencies are `MIT`/`ISC`/`Apache-2.0`, and project license assignment remains with the repository owner.

## Responsible AI & Human Approval

Gemini never sees raw spreadsheet rows, room IDs, dates, or free-text fields—only aggregated `{key, count, severity}` JSON. Local code formats all numbers and actions, and server-side SHA-256 approval checks ensure no unapproved or edited draft can be exported as an approved management note.
