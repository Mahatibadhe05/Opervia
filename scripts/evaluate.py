"""Evaluate baseline 100-record fixture, 32-case edge-case CSV suite, and pipeline checks."""
import csv
import json
from datetime import date
from pathlib import Path
from unittest.mock import Mock

from opervia.exceptions import RULES
from opervia.export import approve, approved_note, exception_csv
from opervia.orchestrator import analyze

ROOT = Path(__file__).resolve().parents[1]
QUALITY = {
    "invalid_width",
    "missing_value",
    "duplicate_record",
    "invalid_identifier",
    "invalid_department",
    "invalid_kind",
    "inconsistent_status",
    "invalid_priority",
    "invalid_room_status",
    "invalid_date",
}


def scores(expected, actual, universe):
    tp = len(expected & actual)
    fp = len(actual - expected)
    fn = len(expected - actual)
    tn = len(universe - (expected | actual))
    precision = tp / (tp + fp) if tp + fp else 0.0
    recall = tp / (tp + fn) if tp + fn else 0.0
    f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
    return dict(tp=tp, fp=fp, fn=fn, tn=tn, precision=precision, recall=recall, f1=f1)


def evaluate_dataset(ops_path: Path, truth_path: Path, as_of: date):
    with truth_path.open(newline="", encoding="utf-8") as source:
        truth = list(csv.DictReader(source))
    expected = {
        (int(row["row"]), label)
        for row in truth
        for label in row["expected_categories"].split(";")
        if label
    }
    run = analyze(ops_path.name, ops_path.read_bytes(), as_of)
    if run.error:
        raise SystemExit(run.error)
    with ops_path.open(newline="", encoding="utf-8") as source:
        fixture = list(csv.DictReader(source))
    if [(int(row["row"]), row["record_id"]) for row in truth] != [
        (index, record["record_id"]) for index, record in enumerate(fixture, 2)
    ]:
        raise SystemExit(f"Ground truth does not correspond to {ops_path.name}.")
    actual = {(finding.row, finding.category) for finding in run.findings}
    rows = {int(row["row"]) for row in truth}
    universe = {(row, category) for row in rows for category in RULES.keys() | QUALITY}
    if not (expected | actual) <= universe:
        raise SystemExit("Unknown row or category.")
    return {
        "records": len(rows),
        "row_level": scores({row for row, _ in expected}, {row for row, _ in actual}, rows),
        "label_level": scores(expected, actual, universe),
        "missed_labels": sorted(expected - actual),
        "unexpected_labels": sorted(actual - expected),
    }


def evaluate_pipeline_cases(as_of: date):
    """Verify non-row pipeline contracts: malformed inputs, AI fallback, and approval/export integrity."""
    cases = []

    missing_hdr = analyze("bad.csv", b"record_id\nOP-1", as_of)
    cases.append(("EP-01_missing_columns", bool(missing_hdr.error and "Missing required columns" in missing_hdr.error)))

    bad_xlsx = analyze("corrupt.xlsx", b"not-an-xlsx", as_of)
    cases.append(("EP-02_corrupt_xlsx", bool(bad_xlsx.error)))

    bad_fmt = analyze("report.pdf", b"%PDF", as_of)
    cases.append(("EP-03_unsupported_format", bool(bad_fmt.error)))

    valid_csv = (
        b"record_id,department,room_id,kind,status,due_date,priority,room_status\n"
        b"OP-1,Engineering,H-101,maintenance,open,2026-12-04,high,available\n"
    )
    ai_err = analyze("ai.csv", valid_csv, as_of, planner=Mock(side_effect=RuntimeError("secret_key")))
    cases.append((
        "EP-04_gemini_error_fallback",
        ai_err.source == "Fallback" and "secret_key" not in " ".join(ai_err.logs),
    ))

    ai_bad_json = analyze("ai.csv", valid_csv, as_of, planner=Mock(return_value='{"order":["invented"]}'))
    cases.append(("EP-05_gemini_invalid_schema_fallback", ai_bad_json.source == "Fallback"))

    token = approve(ai_err.note)
    edited_blocked = False
    try:
        approved_note(ai_err.note + " edited", token, "md")
    except ValueError:
        edited_blocked = True
    raw_csv_ok = exception_csv(ai_err.findings).startswith("row,record_id,category,severity,detail")
    cases.append(("EP-06_approval_and_raw_csv_integrity", edited_blocked and raw_csv_ok))

    passed = sum(1 for _, ok in cases if ok)
    return {"total": len(cases), "passed": passed, "failed": [name for name, ok in cases if not ok]}


def main():
    as_of = date(2026, 12, 5)
    baseline = evaluate_dataset(
        ROOT / "data" / "sample_operations.csv",
        ROOT / "data" / "ground_truth.csv",
        as_of,
    )
    edge_cases = evaluate_dataset(
        ROOT / "data" / "edge_cases_operations.csv",
        ROOT / "data" / "edge_cases_ground_truth.csv",
        as_of,
    )
    pipeline = evaluate_pipeline_cases(as_of)
    print(json.dumps({
        "baseline_100": baseline,
        "edge_cases_32": edge_cases,
        "pipeline_cases": pipeline,
    }, indent=2))


if __name__ == "__main__":
    main()
