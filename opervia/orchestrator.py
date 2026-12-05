from dataclasses import dataclass, field

from .exceptions import detect
from .ingestion import InputError, ingest
from .metrics import calculate
from .summarizer import summarize
from .validation import validate


@dataclass
class Run:
    logs: list
    findings: list
    stats: dict | None = None
    note: str = ""
    source: str = ""
    error: str = ""
    records: list = field(default_factory=list)


def analyze(name, content, as_of, planner=None):
    logs = ["INFO | Starting spreadsheet ingestion."]
    try:
        columns, rows = ingest(name, content)
        logs.append(f"INFO | Ingested {len(rows)} records. Validating schema and rows.")
        valid, quality = validate(columns, rows)
    except InputError as error:
        logs.append(f"ERROR | {error}")
        return Run(logs, [], error=str(error))
    if quality:
        logs.append(f"WARNING | Found {len(quality)} data quality issues.")
    operational = detect(valid, as_of)
    findings = quality + operational
    logs.append(f"INFO | Detected {len(operational)} operational exceptions. Calculating metrics.")
    stats = calculate(len(rows), valid, findings)
    note, source, note_log = summarize(stats, as_of, planner)
    level = "WARNING" if planner is not None and source == "Fallback" and findings else "INFO"
    logs.append(f"{level} | {note_log}")
    logs.append("INFO | Draft ready for review and approval.")
    records = [(line, dict(zip(columns, cells))) for line, cells in rows]
    return Run(logs, findings, stats, note, source, records=records)
