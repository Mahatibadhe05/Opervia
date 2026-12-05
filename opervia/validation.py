import re
from collections import Counter
from datetime import date, datetime

from .ingestion import InputError
from .schemas import COLUMNS, STATUSES, Finding, Record

IDENTIFIER = re.compile(r"[A-Za-z0-9][A-Za-z0-9_-]{0,63}")


def _text(value):
    return str(value).strip() if value is not None else ""


def _date(value):
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    result = date.fromisoformat(_text(value))
    if result.isoformat() != _text(value):
        raise ValueError("Use YYYY-MM-DD.")
    return result


def validate(columns, rows):
    missing = sorted(set(COLUMNS) - set(columns))
    if missing:
        raise InputError("Missing required columns: " + ", ".join(missing))
    mapped = [(line, dict(zip(columns, cells)), len(cells)) for line, cells in rows]
    ids = Counter(_text(row.get("record_id")).casefold() for _, row, _ in mapped)
    valid, findings = [], []
    for line, raw, width in mapped:
        values = {field: _text(raw.get(field)) for field in COLUMNS}
        identifier = values["record_id"]
        kind, status, priority, room_status = (
            values[field].casefold() for field in ("kind", "status", "priority", "room_status")
        )
        issues = []
        if width != len(columns):
            issues.append(("invalid_width", "Wrong number of fields."))
        for field, value in values.items():
            if not value:
                issues.append(("missing_value", f"{field} is required."))
        if identifier and ids[identifier.casefold()] > 1:
            issues.append(("duplicate_record", "Record ID occurs more than once."))
        for field in ("record_id", "room_id"):
            if values[field] and not IDENTIFIER.fullmatch(values[field]):
                issues.append(("invalid_identifier", f"{field} must be a safe identifier."))
        if not isinstance(raw.get("department"), str) or values["department"].startswith("="):
            issues.append(("invalid_department", "Department must be text, with no formula."))
        if kind not in STATUSES:
            issues.append(("invalid_kind", "Unknown operational category."))
        elif status not in STATUSES[kind]:
            issues.append(("inconsistent_status", "Status is invalid for this category."))
        if priority not in {"low", "medium", "high"}:
            issues.append(("invalid_priority", "Priority must be low, medium, or high."))
        if room_status not in {"available", "occupied", "out_of_service", "n/a"}:
            issues.append(("invalid_room_status", "Unknown room status."))
        try:
            due = _date(raw.get("due_date"))
        except ValueError:
            issues.append(("invalid_date", "Due date must be an Excel date or YYYY-MM-DD."))
        if issues:
            label = identifier if IDENTIFIER.fullmatch(identifier) else ""
            findings.extend(Finding(line, label, key, "Warning", detail) for key, detail in issues)
        else:
            valid.append((line, Record(identifier, values["department"], values["room_id"],
                                        kind, status, due, priority, room_status)))
    return valid, findings
