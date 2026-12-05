# Opervia — Portfolio Case Study

**Project**: Opervia — AI Workflow Automation Agent (4th AI-Agent Internship Project)  
**Requirement**: *"A small agent that reads a spreadsheet, flags exceptions and writes a status note."*

## Summary

Opervia demonstrates reliable tool-using automation by combining deterministic spreadsheet validation and rule detection in Python with structured-output Gemini prioritization, strict error handling, and a human-in-the-loop approval workflow.

| Overview | Management Note |
|---|---|
| ![Overview](docs/screenshots/01_overview.png) | ![Management Note](docs/screenshots/05_management_note.png) |

## Technical Highlights

- **Deterministic core + bounded AI**: Data parsing, validation, 5 operational rules, and metric calculations are 100% deterministic in Python. Gemini is strictly optional (off by default) and constrained via Pydantic (`NotePlan`, `strict=True`, `extra="forbid"`) to rank verified category totals only.
- **Graceful degradation**: Distinguishes `"Deterministic"` mode from `"Fallback"` mode after failed or invalid AI output, logging sanitized stage events without exposing credentials or stack traces.
- **Approval & export integrity**: Raw findings CSV exports are formula-escaped (`=`, `+`, `-`, `@`, control prefixes) and available immediately for triage. Executive management notes and individual record notes are bound server-side by SHA-256 content hashes; editing an approved draft invalidates approval and blocks `.md`/`.txt` exports (`HTTP 409`) until re-approved.
- **Full-stack alignment**: Local HTTP bridge ([api.py](api.py)) connects the React + TypeScript + Tailwind UI to the Python engine (`opervia/`), surfacing backend errors, execution logs, data-quality counts, and category breakdowns.

## Verification & Results

- **49 / 49** unit & API regression tests passing (`pytest`, Gemini mocked).
- **1.000** Precision / Recall / F1 across both the **100-row synthetic baseline** (`56` row TP, `67` label TP) and an independent **32-row edge-case suite** (`22` row TP, `23` label TP), plus **6 / 6** pipeline/error-handling checks ([docs/VERIFICATION.md](docs/VERIFICATION.md)).
- **Limitations**: Synthetic benchmark data; session-scoped in-memory persistence (no database); `gemini-2.5-flash` returned `HTTP 404 NOT_FOUND` (`Fallback` verified), while active Free-tier `gemini-3.8-flash` passed live `Gemini-assisted` verification; optional project `LICENSE` pending owner authorization; third-party notices and asset provenance documented in [LICENSING.md](LICENSING.md).

## Two-Minute Demo Outline

1. **0:00–0:25 — Problem & Overview**: Launch `api.py`, open `http://127.0.0.1:8765/`, show the 100-record synthetic overview (`56 of 100 need attention`, `20` Critical, `36` Warning, `21` data errors) and expandable **Execution logs**.
2. **0:25–0:55 — Upload & Validation**: Open **Upload spreadsheet**, point out the disabled Gemini toggle (zero unconfigured API calls), upload an invalid CSV to show `400` schema error handling, then upload a valid `.xlsx` and change the analysis date to show deterministic rule re-evaluation.
3. **0:55–1:25 — Exception Triage**: Open **Exception queue**, expand **Category breakdown**, filter by `Critical`, and inspect `OP-003` in the **Exception detail drawer** (two overlapping findings, distinct factual summaries vs. recommended actions).
4. **1:25–2:00 — Human Approval & Export Gating**: Open **Management note**, show `Source: Deterministic`, demonstrate that `.md`/`.txt` exports are blocked while `Draft`, export raw findings `.csv`, approve the draft, export `.md`/`.txt`, then edit a character to prove approval invalidation re-blocks export.
