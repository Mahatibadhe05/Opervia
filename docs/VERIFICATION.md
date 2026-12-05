# Opervia Verification Evidence

Evaluation executed on `2026-12-05` via `.\.venv\Scripts\python.exe -m scripts.evaluate` (`\$0.00` API cost, zero live Gemini calls).

## 1. Summary Metrics

| Suite | Records / Cases | Row TP / FP / FN / TN | Row P / R / F1 | Label TP / FP / FN / TN | Label P / R / F1 |
|---|---:|---:|---:|---:|---:|
| Baseline synthetic ([sample_operations.csv](../data/sample_operations.csv)) | 100 | 56 / 0 / 0 / 44 | 1.000 / 1.000 / 1.000 | 67 / 0 / 0 / 1433 | 1.000 / 1.000 / 1.000 |
| Independent edge cases ([edge_cases_operations.csv](../data/edge_cases_operations.csv)) | 32 | 22 / 0 / 0 / 10 | 1.000 / 1.000 / 1.000 | 23 / 0 / 0 / 457 | 1.000 / 1.000 / 1.000 |
| Pipeline checks (`scripts/evaluate.py`) | 6 | — | 6 / 6 passed | — | 0 failed |

> [!NOTE]
> The 100-record baseline repeats 20 scenario templates 5× (plus duplicate IDs on rows 100–101) to test pipeline scale and reproducibility. The 38 distinct cases below (32 row-level edge cases + 6 pipeline checks) are independently defined in [data/edge_cases_ground_truth.csv](../data/edge_cases_ground_truth.csv) and [scripts/evaluate.py](../scripts/evaluate.py).

## 2. Independent Edge-Case & Pipeline Suite (38 Distinct Cases)

### Row-Level Edge Cases (32 Cases)

| Row | Record | Scenario Tested | Expected Categories | Result |
|---:|---|---|---|---|
| 2 | EC-01 | Future open maintenance (`occupied`) | No finding | Pass |
| 3 | EC-02 | Boundary date (`due == 2026-12-05`, `out_of_service`) | No finding | Pass |
| 4 | EC-03 | Overdue date (`2026-12-04`) but `resolved` & `available` | No finding | Pass |
| 5 | EC-04 | Overdue housekeeping but `completed` | No finding | Pass |
| 6 | EC-05 | Housekeeping `in_progress` due today (`2026-12-05`) | No finding | Pass |
| 7 | EC-06 | Overdue date payment but `paid` | No finding | Pass |
| 8 | EC-07 | Outstanding payment due today (`2026-12-05`) | No finding | Pass |
| 9 | EC-08 | High-priority incident `resolved` | No finding | Pass |
| 10 | EC-09 | Medium-priority open incident overdue | No finding | Pass |
| 11 | EC-10 | Overdue `open` maintenance (`occupied`) | `overdue_maintenance` | Pass |
| 12 | EC-11 | Overdue `in_progress` maintenance (`out_of_service`) | `overdue_maintenance` | Pass |
| 13 | EC-12 | Future `in_progress` maintenance on `available` room | `available_room_maintenance` | Pass |
| 14 | EC-13 | Due-today `open` maintenance on `available` room | `available_room_maintenance` | Pass |
| 15 | EC-14 | Overlapping: overdue + `available` room maintenance | `overdue_maintenance`, `available_room_maintenance` | Pass |
| 16 | EC-15 | Overdue `pending` housekeeping | `overdue_housekeeping` | Pass |
| 17 | EC-16 | Overdue `in_progress` housekeeping | `overdue_housekeeping` | Pass |
| 18 | EC-17 | Overdue `outstanding` payment (`n/a` room) | `overdue_payment` | Pass |
| 19 | EC-18 | Future `open` high-priority incident | `high_priority_incident` | Pass |
| 20 | EC-19 | Overdue `investigating` high-priority incident | `high_priority_incident` | Pass |
| 21 | EC-20 | Missing required `department` value | `missing_value` | Pass |
| 22 | EC-21 | Non-leap-year calendar date (`2026-02-29`) | `invalid_date` | Pass |
| 23 | EC-22 | Non-canonical date format (`20261204`) | `invalid_date` | Pass |
| 24 | EC-23 | Inconsistent status (`maintenance` + `completed`) | `inconsistent_status` | Pass |
| 25 | EC-24 | Invalid priority enum (`urgent`) | `invalid_priority` | Pass |
| 26 | EC-25 | Invalid room status enum (`clean`) | `invalid_room_status` | Pass |
| 27 | EC-26 | Unknown operational kind (`concierge`) | `invalid_kind` | Pass |
| 28 | EC-27 | Formula injection in `department` (`=CMD()`) | `invalid_department` | Pass |
| 29 | EC-28 | Invalid `room_id` syntax (`H 128` with space) | `invalid_identifier` | Pass |
| 30 | EC-29 | Wrong CSV column count (9 fields instead of 8) | `invalid_width` | Pass |
| 31 | EC-DUP | Duplicate record ID (uppercase copy) | `duplicate_record` | Pass |
| 32 | ec-dup | Duplicate record ID (case-insensitive match) | `duplicate_record` | Pass |
| 33 | EC-32 | Future `pending` housekeeping (`occupied`) | No finding | Pass |

### Pipeline, Fallback & Approval Integrity Cases (6 Cases)

| ID | Check | Outcome |
|---|---|---|
| EP-01 | Missing required CSV columns returns structured error | Pass |
| EP-02 | Corrupt `.xlsx` payload returns user-facing error | Pass |
| EP-03 | Unsupported `.pdf` upload rejected | Pass |
| EP-04 | Gemini exception triggers `Fallback` without leaking secret string | Pass |
| EP-05 | Invented category JSON rejected by `NotePlan` -> `Fallback` | Pass |
| EP-06 | Editing approved note invalidates export; raw findings CSV remains valid | Pass |

## 3. Controlled Live Gemini Verification

1. **Legacy model fallback (`gemini-2.5-flash`, 1 request, no retries)**: UI request (`use_gemini=true`) on [sample_operations.csv](../data/sample_operations.csv) returned `HTTP 404 NOT_FOUND` and triggered clean fallback (`noteSource: "Fallback"`, log: `WARNING | Gemini API error (HTTP 404 NOT_FOUND). Used deterministic fallback.`).
2. **Active Free-tier model (`gemini-3.8-flash`, 1 discovery `models.list()` + 1 live request, no retries)**: UI request (`use_gemini=true`) succeeded (`HTTP 200`, `noteSource: "Gemini-assisted"`, toast: `Loaded 100 records (56 needing attention · Gemini-assisted).`, log: `INFO | Validated Gemini prioritization.`). Strict `NotePlan` validation passed; Critical categories remained first (`High priority incident`, `Available room maintenance`), followed by Gemini-prioritized Warning categories (`Overdue maintenance`, `Invalid date`, `Overdue housekeeping`, `Overdue payment`, `Inconsistent status`, `Invalid priority`, `Missing value`, `Duplicate record`). Deterministic metrics remained unchanged (`100` rows, `56` needing attention, `20` Critical, `36` Warning, `44` Normal, `67` findings, `21` invalid rows).

## 4. Fresh-Installation Reproducibility Check

Verified from an isolated `git archive HEAD` extraction (82 files, no `.env`, `package-lock.json` present):
- `npm ci`: 56 packages added, 63 audited, 0 vulnerabilities.
- `npm run build`: `dist/index.html` built in 1.15s.
- `.\.venv\Scripts\python.exe -m pip check`: no broken requirements.
- `api.py` offline startup: `GET /` (`200 OK`) and `GET /api/v1/analyses/latest` (`200 OK`, `noteSource: "Deterministic"`, `geminiConfigured: false`, `56` needing attention, `67` findings).

## 5. Verified UI Evidence

| View | Screenshot |
|---|---|
| Overview & Locally Authored Lobby SVG | ![Overview](screenshots/01_overview.png) |
| Upload Modal & Enabled Gemini Toggle | ![Upload Modal](screenshots/02_upload_modal.png) |
| Exception Queue & Category Breakdown | ![Exception Queue](screenshots/03_exception_queue.png) |
| Exception Detail Drawer & Record Approval | ![Detail Drawer](screenshots/04_exception_detail_drawer.png) |
| Management Note Editor & Export Gating | ![Management Note](screenshots/05_management_note.png) |
| Backend-Unavailable Error Banner | ![Backend Error Banner](screenshots/06_backend_error_banner.png) |
| Live Gemini `HTTP 404` Fallback Evidence | ![Live Gemini Fallback](screenshots/07_gemini_fallback.png) |
| Live `gemini-3.8-flash` `Gemini-assisted` Mode | ![Live Gemini-Assisted](screenshots/08_gemini_assisted.png) |
