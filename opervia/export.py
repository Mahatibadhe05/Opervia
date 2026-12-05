import csv
import hashlib
import io
import re


def _safe(value):
    text = str(value)
    if text.lstrip().startswith(("=", "+", "-", "@")) or text.startswith(("\t", "\r", "\n")):
        return "'" + text
    return text


def exception_csv(findings):
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    writer.writerow(("row", "record_id", "category", "severity", "detail"))
    for item in findings:
        writer.writerow(_safe(value) for value in
                        (item.row, item.record_id, item.category, item.severity, item.detail))
    return output.getvalue()


def approve(note):
    if not note.strip():
        raise ValueError("Enter a status note before approving.")
    return hashlib.sha256(note.encode("utf-8")).hexdigest()


def approved_note(note, approval, fmt):
    if not approval or approve(note) != approval:
        raise ValueError("Approve the current draft before exporting.")
    if fmt == "md":
        return note
    if fmt == "txt":
        return re.sub(r"(?m)^#{1,6} +", "", note).replace("**", "")
    raise ValueError("Unsupported report format.")
