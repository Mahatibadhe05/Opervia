# Workflow and rule reference

| Category | Condition | Severity |
|---|---|---|
| Overdue maintenance | Open or in-progress maintenance is due before the analysis date | Warning |
| Available room maintenance | A maintenance record is open or in progress and its room is available | Critical |
| Overdue housekeeping | Pending or in-progress housekeeping is due before the analysis date | Warning |
| Overdue payment | An outstanding payment is due before the analysis date | Warning |
| High-priority incident | A high-priority incident remains open or under investigation | Critical |
| Data quality | A record violates the input contract described below | Warning |
| No finding | A valid record triggers no rule | Normal |

A record may trigger multiple findings. Severity totals count each row once at its highest severity. A due date equal to the analysis date is still current. All copies of a duplicate record ID are flagged and excluded from operational checks. All other invalid rows are also excluded.

## Input contract

| Column | Accepted values |
|---|---|
| record_id | Unique ASCII identifier, up to 64 characters, using letters, digits, underscores, and hyphens. Starts with a letter or digit. Case-insensitive uniqueness. |
| department | Nonblank text |
| room_id | Same syntax as record_id. Use NA for non-room records. |
| kind | maintenance, housekeeping, payment, incident |
| status | maintenance open/in_progress/resolved, housekeeping pending/in_progress/completed, payment outstanding/paid, incident open/investigating/resolved |
| due_date | YYYY-MM-DD or native Excel date |
| priority | low, medium, high |
| room_status | available, occupied, out_of_service, n/a |

Headers and enum values are normalized. Use a UTF-8 CSV or an XLSX workbook with records in the first worksheet. Workbook formulas are read as text. Row numbers are worksheet rows or logical CSV record positions, including the header. Extra named columns are accepted and ignored. Uploads are limited to 5 MiB, 10,000 rows, 64 header columns, and 32 MiB expanded workbook content.
