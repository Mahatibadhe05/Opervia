"""Local HTTP bridge and session-scoped API for the Opervia React UI."""
import argparse
import json
import mimetypes
import os
import re
import threading
from collections import OrderedDict, defaultdict
from datetime import date, datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit
from uuid import uuid4

from dotenv import load_dotenv

from opervia.exceptions import RULES
from opervia.export import approve, approved_note, exception_csv
from opervia.ingestion import MAX_BYTES
from opervia.orchestrator import analyze
from opervia.summarizer import gemini_plan

ROOT = Path(__file__).resolve().parent
SAMPLE = ROOT / "data" / "sample_operations.csv"
DIST_DIR = (ROOT / "frontend-import" / "Opervia-main" / "dist").resolve()
MAX_STORED_RUNS = 32
MAX_JSON_BODY = 256 * 1024
ALLOWED_APPROVAL_STATUSES = {"draft", "approved", "needs_revision"}
ALLOWED_TARGET_WINDOWS = {
    "Immediate (< 2h)",
    "Same Shift",
    "Within 24h",
    "Weekly Ops Review",
}

load_dotenv(ROOT / ".env")


class ApiError(ValueError):
    """Structured HTTP API error with explicit status code."""

    def __init__(self, status: int, message: str):
        super().__init__(message)
        self.status = status
        self.message = message


class RunStore:
    """Bounded thread-safe in-memory store for session-scoped analysis runs."""

    def __init__(self, max_runs: int = MAX_STORED_RUNS):
        self._runs: OrderedDict[str, dict] = OrderedDict()
        self._lock = threading.Lock()
        self._max_runs = max_runs

    def put(self, entry: dict) -> None:
        with self._lock:
            run_id = entry["runId"]
            self._runs[run_id] = entry
            self._runs.move_to_end(run_id)
            while len(self._runs) > self._max_runs:
                self._runs.popitem(last=False)

    def get(self, run_id: str) -> dict:
        with self._lock:
            entry = self._runs.get(run_id)
            if entry is None:
                raise ApiError(404, "Analysis run not found or expired. Re-run analysis.")
            return entry

    def lock(self) -> threading.Lock:
        return self._lock


RUN_STORE = RunStore()


def gemini_configured() -> bool:
    """Return True if a non-empty GEMINI_API_KEY is configured in the environment."""
    return bool(os.getenv("GEMINI_API_KEY", "").strip())


def sanitize_filename(raw_name: str | None) -> str:
    """Extract a safe single-segment CSV/XLSX filename, stripping path components."""
    if not raw_name:
        raise ApiError(400, "Choose a CSV or XLSX file.")
    cleaned = re.sub(r"[\x00-\x1f\x7f]", "", raw_name).strip()
    basename = re.split(r"[/\\]", cleaned)[-1].strip()
    if not basename or basename in {".", ".."} or basename.startswith("."):
        raise ApiError(400, "Invalid upload filename.")
    suffix = Path(basename).suffix.lower()
    if suffix not in {".csv", ".xlsx"}:
        raise ApiError(400, "Upload a CSV or XLSX file.")
    return basename[:120]


def sanitize_property_name(raw_name: str | None) -> str:
    """Normalize user-entered property name without allowing control characters."""
    if not raw_name:
        return "Opervia"
    cleaned = re.sub(r"[\x00-\x1f\x7f]+", " ", raw_name)
    collapsed = " ".join(cleaned.split())
    return collapsed[:80] if collapsed else "Opervia"


def parse_analysis_date(raw_date: str | None) -> date:
    """Parse strict YYYY-MM-DD analysis date or raise ApiError(400)."""
    text = (raw_date or "2026-12-05").strip()
    try:
        parsed = date.fromisoformat(text)
    except ValueError as error:
        raise ApiError(400, "Analysis date must use YYYY-MM-DD.") from error
    if parsed.isoformat() != text:
        raise ApiError(400, "Analysis date must use YYYY-MM-DD.")
    return parsed


def parse_bool_flag(raw_value: str | None, name: str = "use_gemini") -> bool:
    """Parse explicit boolean query flag, defaulting to False."""
    if raw_value is None or raw_value.strip() == "":
        return False
    normalized = raw_value.strip().lower()
    if normalized in {"1", "true", "yes"}:
        return True
    if normalized in {"0", "false", "no"}:
        return False
    raise ApiError(400, f"Invalid {name} value.")


def _describe_finding(finding, row_values: dict, analysis_date: date) -> tuple[str, str]:
    """Produce distinct factual summary and rule-based recommended action."""
    status = str(row_values.get("status") or "").strip() or "unknown"
    room = str(row_values.get("room_id") or "").strip() or "unspecified"
    due = str(row_values.get("due_date") or "").split(" ")[0].strip() or "missing"
    day = analysis_date.isoformat()
    category = finding.category

    if category == "overdue_maintenance":
        return (
            f"Maintenance record is {status} with due date {due} before {day}.",
            RULES[category][1],
        )
    if category == "available_room_maintenance":
        return (
            f"Room {room} is marked available while maintenance status is {status}.",
            RULES[category][1],
        )
    if category == "overdue_housekeeping":
        return (
            f"Housekeeping record is {status} with due date {due} before {day}.",
            RULES[category][1],
        )
    if category == "overdue_payment":
        return (
            f"Payment remains {status} with due date {due} before {day}.",
            RULES[category][1],
        )
    if category == "high_priority_incident":
        return (
            f"High-priority incident remains {status} (due {due}).",
            RULES[category][1],
        )
    return (finding.detail, "Correct the flagged value in the source spreadsheet and re-run analysis.")


def _compute_summary(stats: dict, records: list[dict]) -> dict:
    """Combine backend operational metrics with current review note statuses."""
    counts = stats["severity"]
    approved = sum(1 for r in records if r["managementNote"]["approvalStatus"] == "approved")
    revision = sum(1 for r in records if r["managementNote"]["approvalStatus"] == "needs_revision")
    draft = len(records) - approved - revision
    return {
        "totalReviews": stats["rows"],
        "validRows": stats["valid_rows"],
        "invalidRows": stats["invalid_rows"],
        "needingAttention": stats["affected_rows"],
        "criticalCount": counts["Critical"],
        "warningCount": counts["Warning"],
        "normalCount": counts["Normal"],
        "totalFindings": stats["findings"],
        "approvedNotes": approved,
        "draftNotes": draft,
        "needsRevisionNotes": revision,
    }


def _build_summary_preview(stats: dict, records: list[dict]) -> str:
    """Build concise overview card summary matching actual backend counts."""
    if stats["affected_rows"] == 0:
        return (
            f"All {stats['rows']} reviewed records passed operational and data-quality checks "
            "with no exceptions flagged."
        )
    crit_depts = _top_departments([r for r in records if r["severity"] == "critical"], 2)
    warn_depts = _top_departments([r for r in records if r["severity"] == "warning"], 2)
    parts = [
        f"{stats['affected_rows']} of {stats['rows']} records need attention across "
        f"{stats['findings']} findings ({stats['severity']['Critical']} critical",
    ]
    if crit_depts:
        parts[0] += f" in {', '.join(crit_depts).lower()}"
    parts[0] += f", {stats['severity']['Warning']} warning"
    if warn_depts:
        parts[0] += f" in {', '.join(warn_depts).lower()}"
    parts[0] += ")."
    if stats["invalid_rows"]:
        parts.append(f"{stats['invalid_rows']} records had data-quality errors.")
    return " ".join(parts)


def _top_departments(records: list[dict], limit: int) -> list[str]:
    counts: dict[str, int] = defaultdict(int)
    for rec in records:
        counts[rec["primaryDepartment"]] += 1
    ordered = sorted(counts.items(), key=lambda item: (-item[1], item[0]))
    return [dept for dept, _ in ordered[:limit]]


def _public_note(note: dict) -> dict:
    """Strip internal approvalHash before sending executive note to client."""
    return {k: v for k, v in note.items() if k != "approvalHash"}


def _public_record(record: dict) -> dict:
    """Strip internal approvalHash from per-record managementNote."""
    return {
        **record,
        "managementNote": _public_note(record["managementNote"]),
    }


def _public_run_payload(entry: dict) -> dict:
    """Serialize stored run entry into client-safe JSON payload."""
    run = entry["run"]
    return {
        "runId": entry["runId"],
        "propertyName": entry["propertyName"],
        "propertyLocation": "",
        "analysisDate": entry["analysisDate"].isoformat(),
        "sourceMode": entry["sourceMode"],
        "sourceLabel": entry["sourceLabel"],
        "uploadedFileName": entry["uploadedFileName"],
        "isPreviewData": False,
        "generatedAt": entry["generatedAt"],
        "noteSource": run.source,
        "useGemini": entry["useGemini"],
        "geminiConfigured": gemini_configured(),
        "logs": list(run.logs),
        "categories": dict(run.stats["categories"]),
        "backendNote": run.note,
        "executiveNote": _public_note(entry["executiveNote"]),
        "reviews": [_public_record(r) for r in entry["records"]],
        "summary": _compute_summary(run.stats, entry["records"]),
    }


def build_analysis(
    name: str,
    data: bytes,
    analysis_date: date,
    sample: bool = False,
    property_name: str = "Opervia",
    use_gemini: bool = False,
    planner=None,
    store: RunStore = RUN_STORE,
) -> dict:
    """Execute the Opervia pipeline, store the session run, and return API JSON."""
    clean_property = sanitize_property_name(property_name)
    selected_planner = (planner or gemini_plan) if use_gemini else None
    run = analyze(name, data, analysis_date, selected_planner)
    if run.error:
        raise ApiError(400, run.error)

    now = datetime.now(timezone.utc).isoformat()
    groups = defaultdict(list)
    for finding in run.findings:
        groups[finding.row].append(finding)

    records = []
    for row, values in run.records:
        findings = groups[row]
        severity = (
            "critical"
            if any(f.severity == "Critical" for f in findings)
            else ("warning" if findings else "normal")
        )
        identifier = findings[0].record_id if findings else str(values.get("record_id") or "")
        department = str(values.get("department") or "Unassigned").strip() or "Unassigned"
        headline = findings[0].category.replace("_", " ").capitalize() if findings else "No exceptions"

        kind = str(values.get("kind") or "").strip()
        status = str(values.get("status") or "").strip()
        due_date = str(values.get("due_date") or "").split(" ")[0].strip()
        priority = str(values.get("priority") or "").strip()
        room_status = str(values.get("room_status") or "").strip()
        record_summary = (
            f"Kind: {kind or 'n/a'} · Status: {status or 'n/a'} · "
            f"Due: {due_date or 'missing'} · Priority: {priority or 'n/a'} · "
            f"Room status: {room_status or 'n/a'}"
        )

        structured_findings = []
        action_lines = []
        for index, f in enumerate(findings):
            summary_text, action_text = _describe_finding(f, values, analysis_date)
            structured_findings.append(
                {
                    "id": f"{row}-{index}",
                    "category": f.category.replace("_", " ").capitalize(),
                    "department": department,
                    "severity": f.severity.lower(),
                    "summary": summary_text,
                    "evidenceQuote": "",
                    "recommendedAction": action_text,
                }
            )
            if action_text not in action_lines:
                action_lines.append(action_text)

        default_record_note = (
            "\n".join(action_lines)
            if action_lines
            else "No exceptions flagged. Continue routine operational monitoring."
        )
        target_window = (
            "Immediate (< 2h)"
            if severity == "critical"
            else ("Same Shift" if severity == "warning" else "Weekly Ops Review")
        )

        records.append(
            {
                "id": str(row),
                "reviewCode": identifier or f"Row {row}",
                "guestName": "",
                "roomNumber": str(values.get("room_id") or ""),
                "roomCategory": "",
                "stayDates": "",
                "reviewDate": analysis_date.isoformat(),
                "channel": "Spreadsheet",
                "rating": None,
                "severity": severity,
                "operations": {
                    "row": row,
                    "kind": kind,
                    "status": status,
                    "dueDate": due_date,
                    "priority": priority,
                    "roomStatus": room_status,
                },
                "primaryDepartment": department,
                "headline": headline,
                "reviewText": record_summary,
                "findings": structured_findings,
                "managementNote": {
                    "body": default_record_note,
                    "ownerDepartment": department,
                    "targetWindow": target_window,
                    "approvalStatus": "draft",
                    "approvalHash": None,
                    "approvedBy": None,
                    "approvedAt": None,
                    "updatedAt": now,
                },
            }
        )

    run_id = uuid4().hex
    executive_note = {
        "title": "Operations note",
        "preparedBy": "Duty Operations Manager",
        "summaryPreview": _build_summary_preview(run.stats, records),
        "body": run.note,
        "approvalStatus": "draft",
        "approvalHash": None,
        "approvedBy": None,
        "approvedAt": None,
        "updatedAt": now,
    }
    entry = {
        "runId": run_id,
        "run": run,
        "analysisDate": analysis_date,
        "propertyName": clean_property,
        "sourceMode": "sample" if sample else "spreadsheet",
        "sourceLabel": "Synthetic sample (100 records)" if sample else name,
        "uploadedFileName": None if sample else name,
        "generatedAt": now,
        "useGemini": use_gemini,
        "executiveNote": executive_note,
        "records": records,
    }
    store.put(entry)
    return _public_run_payload(entry)


def _format_executive_export(entry: dict, fmt: str) -> tuple[str, str, str]:
    """Verify server approval hash and format approved executive note export."""
    note = entry["executiveNote"]
    if note["approvalStatus"] != "approved" or not note["approvalHash"]:
        raise ApiError(409, "Approve the current draft before exporting.")
    try:
        rendered_body = approved_note(note["body"], note["approvalHash"], fmt)
    except ValueError as error:
        raise ApiError(409, str(error)) from error

    date_iso = entry["analysisDate"].isoformat()
    header_lines = [
        f"# {note['title']} — {entry['propertyName']}" if fmt == "md" else f"{note['title']} — {entry['propertyName']}",
        "",
        f"Analysis Date: {date_iso}",
        f"Dataset: {entry['sourceLabel']}",
        f"Note Source: {entry['run'].source}",
        f"Approved By: {note['approvedBy'] or 'Duty Manager'}",
        f"Prepared By: {note['preparedBy']}",
        "",
        "---" if fmt == "md" else "-" * 40,
        "",
        rendered_body,
        "",
    ]
    mime = "text/markdown; charset=utf-8" if fmt == "md" else "text/plain; charset=utf-8"
    return "\n".join(header_lines), f"opervia-management-note-{date_iso}.{fmt}", mime


def _format_brief_export(entry: dict) -> tuple[str, str, str]:
    """Verify executive note approval and format full exceptions brief in Markdown."""
    note = entry["executiveNote"]
    if note["approvalStatus"] != "approved" or not note["approvalHash"]:
        raise ApiError(409, "Approve the current draft before exporting.")
    try:
        approved_body = approved_note(note["body"], note["approvalHash"], "md")
    except ValueError as error:
        raise ApiError(409, str(error)) from error

    date_iso = entry["analysisDate"].isoformat()
    stats = entry["run"].stats
    attention = [r for r in entry["records"] if r["severity"] != "normal"]
    lines = [
        f"# Opervia Operations Brief — {entry['propertyName']}",
        "",
        f"- **Analysis Date:** {date_iso}",
        f"- **Data Source:** {entry['sourceLabel']}",
        f"- **Note Source:** {entry['run'].source}",
        f"- **Approved By:** {note['approvedBy'] or 'Duty Manager'}",
        f"- **Summary:** {stats['affected_rows']} of {stats['rows']} records need attention "
        f"({stats['severity']['Critical']} Critical, {stats['severity']['Warning']} Warning, "
        f"{stats['severity']['Normal']} Normal · {stats['findings']} Findings · "
        f"{stats['invalid_rows']} Data Errors)",
        "",
        f"## {note['title']} (approved)",
        "",
        approved_body,
        "",
        "---",
        "",
    ]
    for rec in attention:
        lines.append(
            f"### {rec['reviewCode']} · {rec['severity'].upper()} · Room {rec['roomNumber']} ({rec['primaryDepartment']})"
        )
        lines.append(f"**{rec['headline']}** — {rec['reviewText']}")
        lines.append("")
        for idx, f in enumerate(rec["findings"], 1):
            lines.append(
                f"{idx}. **{f['category']}** ({f['severity']}): {f['summary']} — *Action:* {f['recommendedAction']}"
            )
        lines.append("")
        rec_note = rec["managementNote"]
        lines.append(
            f"**Record Note** ({rec_note['approvalStatus'].replace('_', ' ')} · "
            f"Owner: {rec_note['ownerDepartment']} · Window: {rec_note['targetWindow']}):"
        )
        lines.append(rec_note["body"])
        lines.append("")
        lines.append("---")
        lines.append("")
    return "\n".join(lines), f"opervia-{date_iso}-full-brief.md", "text/markdown; charset=utf-8"


def _format_record_export(entry: dict, review_id: str, fmt: str) -> tuple[str, str, str]:
    """Verify per-record note approval hash and format approved record export."""
    record = next((r for r in entry["records"] if r["id"] == review_id), None)
    if record is None:
        raise ApiError(404, "Record not found.")
    rec_note = record["managementNote"]
    if rec_note["approvalStatus"] != "approved" or not rec_note["approvalHash"]:
        raise ApiError(409, "Approve the current record note before exporting.")
    try:
        rendered_body = approved_note(rec_note["body"], rec_note["approvalHash"], fmt)
    except ValueError as error:
        raise ApiError(409, str(error)) from error

    date_iso = entry["analysisDate"].isoformat()
    safe_code = re.sub(r"[^A-Za-z0-9_-]+", "-", record["reviewCode"]).strip("-").lower() or "record"
    lines = [
        f"# {record['reviewCode']} · {record['severity'].upper()} · {record['primaryDepartment']}"
        if fmt == "md"
        else f"{record['reviewCode']} | {record['severity'].upper()} | {record['primaryDepartment']}",
        "",
        f"Analysis Date: {date_iso}",
        f"Room: {record['roomNumber'] or 'N/A'}",
        f"Record Details: {record['reviewText']}",
        f"Approved By: {rec_note['approvedBy'] or 'Duty Manager'}",
        f"Owner: {rec_note['ownerDepartment']} | Target Window: {rec_note['targetWindow']}",
        "",
        "Findings:" if fmt == "txt" else "## Findings",
    ]
    for idx, f in enumerate(record["findings"], 1):
        lines.append(f"{idx}. {f['category']} ({f['severity']}): {f['summary']} — Action: {f['recommendedAction']}")
    lines.extend(["", "Approved Follow-up Note:" if fmt == "txt" else "## Approved Follow-up Note", rendered_body, ""])
    mime = "text/markdown; charset=utf-8" if fmt == "md" else "text/plain; charset=utf-8"
    return "\n".join(lines), f"opervia-{safe_code}-{date_iso}.{fmt}", mime


class AnalysisHandler(BaseHTTPRequestHandler):
    """HTTP handler serving verified API endpoints and hardened static assets."""

    server_version = "OperviaHTTP/1.0"
    sys_version = ""

    def log_message(self, format, *args):  # noqa: A002
        # Keep standard request logs concise and free of sensitive data.
        super().log_message(format, *args)

    def _send_security_headers(self, cache_no_store: bool = False) -> None:
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        if cache_no_store:
            self.send_header("Cache-Control", "no-store")

    def send_json(self, status: int, payload: dict) -> None:
        content = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(content)))
        self._send_security_headers(cache_no_store=True)
        self.end_headers()
        self.wfile.write(content)

    def send_download(self, status: int, text: str, filename: str, content_type: str) -> None:
        content = text.encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(content)))
        self.send_header("Content-Disposition", f'attachment; filename="{filename}"')
        self._send_security_headers(cache_no_store=True)
        self.end_headers()
        self.wfile.write(content)

    def _read_bytes(self, max_bytes: int) -> bytes:
        raw_len = self.headers.get("Content-Length")
        if raw_len is None:
            raise ApiError(400, "Missing Content-Length header.")
        try:
            length = int(raw_len)
        except ValueError as error:
            raise ApiError(400, "Invalid Content-Length header.") from error
        if length <= 0:
            raise ApiError(400, "Request body cannot be empty.")
        if length > max_bytes:
            raise ApiError(413, "Upload a file of at most 5 MiB." if max_bytes == MAX_BYTES else "Request body too large.")
        self.connection.settimeout(20)
        data = self.rfile.read(length)
        if len(data) != length:
            raise ApiError(400, "Incomplete request body.")
        return data

    def _read_json(self) -> dict:
        raw = self._read_bytes(MAX_JSON_BODY)
        try:
            parsed = json.loads(raw.decode("utf-8"))
        except Exception as error:
            raise ApiError(400, "Request body must be valid UTF-8 JSON.") from error
        if not isinstance(parsed, dict):
            raise ApiError(400, "JSON body must be an object.")
        return parsed

    def do_GET(self) -> None:
        url = urlsplit(self.path)
        try:
            if url.path.startswith("/api/"):
                self._route_api_get(url)
            else:
                self._serve_static(url.path)
        except ApiError as error:
            self.send_json(error.status, {"error": error.message})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except Exception:
            self.send_json(500, {"error": "Internal server error."})

    def do_POST(self) -> None:
        url = urlsplit(self.path)
        try:
            if not url.path.startswith("/api/"):
                raise ApiError(404, "Unknown endpoint.")
            self._route_api_post(url)
        except ApiError as error:
            self.send_json(error.status, {"error": error.message})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except Exception:
            self.send_json(500, {"error": "Internal server error."})

    def do_PATCH(self) -> None:
        url = urlsplit(self.path)
        try:
            if not url.path.startswith("/api/"):
                raise ApiError(404, "Unknown endpoint.")
            self._route_api_patch(url)
        except ApiError as error:
            self.send_json(error.status, {"error": error.message})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})
        except Exception:
            self.send_json(500, {"error": "Internal server error."})

    def _route_api_get(self, url) -> None:
        query = parse_qs(url.query, keep_blank_values=True)
        if url.path == "/api/v1/analyses/latest":
            day = parse_analysis_date(query.get("analysis_date", [None])[0])
            prop = sanitize_property_name(query.get("property_name", [None])[0])
            use_gemini = parse_bool_flag(query.get("use_gemini", [None])[0])
            payload = build_analysis(
                SAMPLE.name,
                SAMPLE.read_bytes(),
                day,
                sample=True,
                property_name=prop,
                use_gemini=use_gemini,
            )
            self.send_json(200, payload)
            return

        match_findings = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/exports/findings\.csv", url.path)
        if match_findings:
            entry = RUN_STORE.get(match_findings.group(1))
            csv_text = exception_csv(entry["run"].findings)
            date_iso = entry["analysisDate"].isoformat()
            self.send_download(200, csv_text, f"opervia-{date_iso}-findings.csv", "text/csv; charset=utf-8")
            return

        match_note_export = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/exports/note", url.path)
        if match_note_export:
            entry = RUN_STORE.get(match_note_export.group(1))
            fmt = (query.get("format", ["md"])[0] or "md").strip().lower()
            if fmt not in {"md", "txt"}:
                raise ApiError(400, "Unsupported report format. Use md or txt.")
            with RUN_STORE.lock():
                text, fname, mime = _format_executive_export(entry, fmt)
            self.send_download(200, text, fname, mime)
            return

        match_brief = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/exports/brief\.md", url.path)
        if match_brief:
            entry = RUN_STORE.get(match_brief.group(1))
            with RUN_STORE.lock():
                text, fname, mime = _format_brief_export(entry)
            self.send_download(200, text, fname, mime)
            return

        match_record = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/exports/reviews/([^/]+)", url.path)
        if match_record:
            entry = RUN_STORE.get(match_record.group(1))
            fmt = (query.get("format", ["md"])[0] or "md").strip().lower()
            if fmt not in {"md", "txt"}:
                raise ApiError(400, "Unsupported report format. Use md or txt.")
            with RUN_STORE.lock():
                text, fname, mime = _format_record_export(entry, unquote(match_record.group(2)), fmt)
            self.send_download(200, text, fname, mime)
            return

        match_json = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/exports/run\.json", url.path)
        if match_json:
            entry = RUN_STORE.get(match_json.group(1))
            with RUN_STORE.lock():
                payload = _public_run_payload(entry)
            date_iso = entry["analysisDate"].isoformat()
            self.send_download(
                200,
                json.dumps(payload, indent=2),
                f"opervia-{date_iso}-run.json",
                "application/json; charset=utf-8",
            )
            return

        raise ApiError(404, "Unknown endpoint.")

    def _route_api_post(self, url) -> None:
        query = parse_qs(url.query, keep_blank_values=True)
        if url.path == "/api/v1/analyses/upload":
            day = parse_analysis_date(query.get("analysis_date", [None])[0])
            prop = sanitize_property_name(query.get("property_name", [None])[0])
            use_gemini = parse_bool_flag(query.get("use_gemini", [None])[0])
            name = sanitize_filename(query.get("filename", [None])[0])
            data = self._read_bytes(MAX_BYTES)
            payload = build_analysis(
                name,
                data,
                day,
                sample=False,
                property_name=prop,
                use_gemini=use_gemini,
            )
            self.send_json(200, payload)
            return

        match_note_app = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/note/approval", url.path)
        if match_note_app:
            body_json = self._read_json()
            status = body_json.get("approvalStatus")
            if status not in ALLOWED_APPROVAL_STATUSES:
                raise ApiError(400, "Invalid approvalStatus.")
            entry = RUN_STORE.get(match_note_app.group(1))
            with RUN_STORE.lock():
                note = entry["executiveNote"]
                for key in ("title", "preparedBy", "summaryPreview", "body"):
                    if key in body_json:
                        val = body_json[key]
                        if not isinstance(val, str):
                            raise ApiError(400, f"{key} must be a string.")
                        note[key] = val
                now = datetime.now(timezone.utc).isoformat()
                if status == "approved":
                    try:
                        note["approvalHash"] = approve(note["body"])
                    except ValueError as error:
                        raise ApiError(400, str(error)) from error
                    reviewer = body_json.get("reviewerLabel")
                    note["approvedBy"] = str(reviewer).strip()[:60] if isinstance(reviewer, str) and reviewer.strip() else "Duty Manager"
                    note["approvedAt"] = now
                    entry["run"].logs.append("INFO | User approved the management note.")
                else:
                    note["approvalHash"] = None
                    note["approvedBy"] = None
                    note["approvedAt"] = None
                    if status == "needs_revision":
                        entry["run"].logs.append("WARNING | Management note flagged for revision.")
                    else:
                        entry["run"].logs.append("INFO | Management note returned to draft.")
                note["approvalStatus"] = status
                note["updatedAt"] = now
                response = {"executiveNote": _public_note(note), "logs": list(entry["run"].logs)}
            self.send_json(200, response)
            return

        match_note_reset = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/note/reset", url.path)
        if match_note_reset:
            entry = RUN_STORE.get(match_note_reset.group(1))
            with RUN_STORE.lock():
                note = entry["executiveNote"]
                now = datetime.now(timezone.utc).isoformat()
                note["body"] = entry["run"].note
                note["summaryPreview"] = _build_summary_preview(entry["run"].stats, entry["records"])
                note["approvalStatus"] = "draft"
                note["approvalHash"] = None
                note["approvedBy"] = None
                note["approvedAt"] = None
                note["updatedAt"] = now
                entry["run"].logs.append("INFO | Rebuilt management note draft from backend findings.")
                response = {"executiveNote": _public_note(note), "logs": list(entry["run"].logs)}
            self.send_json(200, response)
            return

        match_rec_app = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/reviews/([^/]+)/approval", url.path)
        if match_rec_app:
            body_json = self._read_json()
            status = body_json.get("approvalStatus")
            if status not in ALLOWED_APPROVAL_STATUSES:
                raise ApiError(400, "Invalid approvalStatus.")
            entry = RUN_STORE.get(match_rec_app.group(1))
            review_id = unquote(match_rec_app.group(2))
            with RUN_STORE.lock():
                record = next((r for r in entry["records"] if r["id"] == review_id), None)
                if record is None:
                    raise ApiError(404, "Record not found.")
                rec_note = record["managementNote"]
                if "body" in body_json:
                    if not isinstance(body_json["body"], str):
                        raise ApiError(400, "body must be a string.")
                    rec_note["body"] = body_json["body"]
                if "ownerDepartment" in body_json:
                    if not isinstance(body_json["ownerDepartment"], str) or not body_json["ownerDepartment"].strip():
                        raise ApiError(400, "ownerDepartment must be a non-empty string.")
                    rec_note["ownerDepartment"] = body_json["ownerDepartment"].strip()[:80]
                if "targetWindow" in body_json:
                    if body_json["targetWindow"] not in ALLOWED_TARGET_WINDOWS:
                        raise ApiError(400, "Invalid targetWindow.")
                    rec_note["targetWindow"] = body_json["targetWindow"]

                now = datetime.now(timezone.utc).isoformat()
                if status == "approved":
                    try:
                        rec_note["approvalHash"] = approve(rec_note["body"])
                    except ValueError as error:
                        raise ApiError(400, str(error)) from error
                    reviewer = body_json.get("reviewerLabel")
                    rec_note["approvedBy"] = str(reviewer).strip()[:60] if isinstance(reviewer, str) and reviewer.strip() else "Duty Manager"
                    rec_note["approvedAt"] = now
                    entry["run"].logs.append(f"INFO | User approved record note for {record['reviewCode']}.")
                else:
                    rec_note["approvalHash"] = None
                    rec_note["approvedBy"] = None
                    rec_note["approvedAt"] = None
                    entry["run"].logs.append(
                        f"INFO | Record note for {record['reviewCode']} marked as {status}."
                    )
                rec_note["approvalStatus"] = status
                rec_note["updatedAt"] = now
                response = {
                    "review": _public_record(record),
                    "summary": _compute_summary(entry["run"].stats, entry["records"]),
                    "logs": list(entry["run"].logs),
                }
            self.send_json(200, response)
            return

        raise ApiError(404, "Unknown endpoint.")

    def _route_api_patch(self, url) -> None:
        match_note = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/note", url.path)
        if match_note:
            body_json = self._read_json()
            entry = RUN_STORE.get(match_note.group(1))
            with RUN_STORE.lock():
                note = entry["executiveNote"]
                was_approved = note["approvalStatus"] == "approved"
                for key in ("title", "preparedBy", "summaryPreview", "body"):
                    if key in body_json:
                        val = body_json[key]
                        if not isinstance(val, str):
                            raise ApiError(400, f"{key} must be a string.")
                        note[key] = val
                now = datetime.now(timezone.utc).isoformat()
                note["approvalStatus"] = "draft"
                note["approvalHash"] = None
                note["approvedBy"] = None
                note["approvedAt"] = None
                note["updatedAt"] = now
                if was_approved:
                    entry["run"].logs.append("INFO | Management note edited; previous approval cleared.")
                response = {"executiveNote": _public_note(note), "logs": list(entry["run"].logs)}
            self.send_json(200, response)
            return

        match_rec = re.fullmatch(r"/api/v1/analyses/([a-f0-9]+)/reviews/([^/]+)/note", url.path)
        if match_rec:
            body_json = self._read_json()
            entry = RUN_STORE.get(match_rec.group(1))
            review_id = unquote(match_rec.group(2))
            with RUN_STORE.lock():
                record = next((r for r in entry["records"] if r["id"] == review_id), None)
                if record is None:
                    raise ApiError(404, "Record not found.")
                rec_note = record["managementNote"]
                was_approved = rec_note["approvalStatus"] == "approved"
                if "body" in body_json:
                    if not isinstance(body_json["body"], str):
                        raise ApiError(400, "body must be a string.")
                    rec_note["body"] = body_json["body"]
                if "ownerDepartment" in body_json:
                    if not isinstance(body_json["ownerDepartment"], str) or not body_json["ownerDepartment"].strip():
                        raise ApiError(400, "ownerDepartment must be a non-empty string.")
                    rec_note["ownerDepartment"] = body_json["ownerDepartment"].strip()[:80]
                if "targetWindow" in body_json:
                    if body_json["targetWindow"] not in ALLOWED_TARGET_WINDOWS:
                        raise ApiError(400, "Invalid targetWindow.")
                    rec_note["targetWindow"] = body_json["targetWindow"]
                now = datetime.now(timezone.utc).isoformat()
                rec_note["approvalStatus"] = "draft"
                rec_note["approvalHash"] = None
                rec_note["approvedBy"] = None
                rec_note["approvedAt"] = None
                rec_note["updatedAt"] = now
                if was_approved:
                    entry["run"].logs.append(f"INFO | Record note for {record['reviewCode']} edited; approval cleared.")
                response = {
                    "review": _public_record(record),
                    "summary": _compute_summary(entry["run"].stats, entry["records"]),
                    "logs": list(entry["run"].logs),
                }
            self.send_json(200, response)
            return

        raise ApiError(404, "Unknown endpoint.")

    def _serve_static(self, raw_path: str) -> None:
        decoded = unquote(raw_path)
        if "\x00" in decoded or "\\" in decoded or ":" in decoded:
            raise ApiError(403, "Forbidden.")
        rel = decoded.lstrip("/")
        if not rel:
            rel = "index.html"
        parts = [part for part in rel.split("/") if part]
        if any(part in {".", ".."} or part.startswith(".") for part in parts):
            raise ApiError(403, "Forbidden.")
        target = (DIST_DIR / Path(*parts)).resolve()
        if not target.is_relative_to(DIST_DIR) or not target.is_file():
            if rel == "favicon.ico":
                self.send_response(204)
                self._send_security_headers()
                self.end_headers()
                return
            raise ApiError(404, "Not found.")
        content = target.read_bytes()
        mime, _ = mimetypes.guess_type(target.name)
        if target.suffix.lower() == ".svg":
            mime = "image/svg+xml"
        self.send_response(200)
        self.send_header("Content-Type", mime or "application/octet-stream")
        self.send_header("Content-Length", str(len(content)))
        self._send_security_headers()
        self.end_headers()
        self.wfile.write(content)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Serve the Opervia UI and analysis locally.")
    parser.add_argument("--port", type=int, default=8765)
    options = parser.parse_args()
    with ThreadingHTTPServer(("127.0.0.1", options.port), AnalysisHandler) as server:
        print(f"Opervia analysis API listening on http://localhost:{options.port}/", flush=True)
        server.serve_forever()
