import csv
import io
import json
import unittest
from datetime import date
from unittest.mock import Mock

from openpyxl import Workbook

from opervia.export import approve, approved_note, exception_csv
from opervia.ingestion import MAX_BYTES, InputError, ingest
from opervia.orchestrator import analyze
from opervia.schemas import COLUMNS, Finding

DAY = date(2026, 12, 5)
BASE = dict(record_id="OP-001", department="Engineering", room_id="H-101",
            kind="maintenance", status="open", due_date="2026-12-06",
            priority="medium", room_status="occupied")


def content(*records):
    output = io.StringIO()
    writer = csv.DictWriter(output, fieldnames=COLUMNS)
    writer.writeheader()
    writer.writerows(records)
    return output.getvalue().encode()


def run(*records, planner=None):
    return analyze("sample.csv", content(*records), DAY, planner)


def categories(result):
    return [finding.category for finding in result.findings]


class WorkflowTests(unittest.TestCase):
    def test_future_maintenance(self):
        result = run(BASE)
        self.assertEqual(result.stats["severity"], {"Critical": 0, "Warning": 0, "Normal": 1})

    def test_overdue_maintenance(self):
        self.assertEqual(categories(run(BASE | {"due_date": "2026-12-04"})),
                         ["overdue_maintenance"])

    def test_available_room(self):
        self.assertEqual(run(BASE | {"room_status": "available"}).findings[0].severity, "Critical")

    def test_overdue_housekeeping(self):
        self.assertEqual(categories(run(BASE | {"kind": "housekeeping", "status": "pending",
                                                "due_date": "2026-12-04"})), ["overdue_housekeeping"])

    def test_overdue_payment(self):
        self.assertEqual(categories(run(BASE | {"kind": "payment", "status": "outstanding",
                                                "due_date": "2026-12-04"})), ["overdue_payment"])

    def test_high_priority_incident(self):
        self.assertEqual(categories(run(BASE | {"kind": "incident", "priority": "high"})),
                         ["high_priority_incident"])

    def test_due_today(self):
        self.assertFalse(categories(run(BASE | {"due_date": DAY.isoformat()})))

    def test_resolved_maintenance(self):
        self.assertFalse(categories(run(BASE | {"status": "resolved", "room_status": "available",
                                                 "due_date": "2026-12-04"})))

    def test_completed_housekeeping(self):
        self.assertFalse(categories(run(BASE | {"kind": "housekeeping", "status": "completed",
                                                 "due_date": "2026-12-04"})))

    def test_paid_payment(self):
        self.assertFalse(categories(run(BASE | {"kind": "payment", "status": "paid",
                                                 "due_date": "2026-12-04"})))

    def test_resolved_incident(self):
        self.assertFalse(categories(run(BASE | {"kind": "incident", "priority": "high",
                                                 "status": "resolved"})))

    def test_medium_incident(self):
        self.assertFalse(categories(run(BASE | {"kind": "incident"})))

    def test_overlapping_rules_count_once_in_severity(self):
        result = run(BASE | {"room_status": "available", "due_date": "2026-12-04"})
        self.assertEqual(categories(result), ["overdue_maintenance", "available_room_maintenance"])
        self.assertEqual(result.stats["affected_rows"], 1)
        self.assertEqual(result.stats["severity"]["Critical"], 1)
        self.assertEqual(result.stats["findings"], 2)

    def test_missing_columns(self):
        self.assertIn("Missing required columns", analyze("x.csv", b"record_id\nOP-001", DAY).error)

    def test_duplicate_columns(self):
        with self.assertRaisesRegex(InputError, "unique"):
            ingest("x.csv", b"key,KEY\na,b")

    def test_blank_column(self):
        with self.assertRaisesRegex(InputError, "nonblank"):
            ingest("x.csv", b"key,\na,b")

    def test_missing_value(self):
        self.assertIn("missing_value", categories(run(BASE | {"department": ""})))

    def test_invalid_calendar_date(self):
        self.assertEqual(categories(run(BASE | {"due_date": "2026-02-30"})), ["invalid_date"])

    def test_noncanonical_date(self):
        self.assertIn("invalid_date", categories(run(BASE | {"due_date": "20261205"})))

    def test_inconsistent_status(self):
        self.assertIn("inconsistent_status", categories(run(BASE | {"status": "paid"})))

    def test_invalid_priority(self):
        self.assertIn("invalid_priority", categories(run(BASE | {"priority": "urgent"})))

    def test_invalid_room_status(self):
        self.assertIn("invalid_room_status", categories(run(BASE | {"room_status": "clean"})))

    def test_duplicate_records_case_insensitive(self):
        result = run(BASE, BASE | {"record_id": "op-001"})
        self.assertEqual(categories(result), ["duplicate_record", "duplicate_record"])
        self.assertEqual(result.stats["valid_rows"], 0)

    def test_wrong_field_count(self):
        self.assertIn("invalid_width", categories(analyze(
            "x.csv", content(BASE).rstrip() + b",extra\n", DAY)))

    def test_empty_bytes(self):
        self.assertTrue(analyze("x.csv", b"", DAY).error)

    def test_header_only(self):
        self.assertIn("no data", run().error)

    def test_corrupted_csv(self):
        self.assertTrue(analyze("x.csv", b'key\n"unclosed', DAY).error)

    def test_corrupted_workbook(self):
        self.assertTrue(analyze("x.xlsx", b"not a workbook", DAY).error)

    def test_unsupported_format(self):
        self.assertTrue(analyze("x.pdf", b"x", DAY).error)

    def test_size_limit(self):
        self.assertIn("5 MiB", analyze("x.csv", b"x" * (MAX_BYTES + 1), DAY).error)

    def test_excel_date(self):
        workbook = Workbook()
        workbook.active.append(COLUMNS)
        record = BASE | {"due_date": date(2026, 12, 4)}
        workbook.active.append([record[key] for key in COLUMNS])
        stream = io.BytesIO()
        workbook.save(stream)
        self.assertEqual(categories(analyze("x.xlsx", stream.getvalue(), DAY)), ["overdue_maintenance"])

    def test_gemini_failure_redacted(self):
        planner = Mock(side_effect=RuntimeError("private token inside error"))
        result = run(BASE | {"room_status": "available"}, planner=planner)
        self.assertEqual(result.source, "Fallback")
        self.assertNotIn("private token", " ".join(result.logs))
        self.assertIn("Available room maintenance", result.note)

    def test_invalid_model_json(self):
        result = run(BASE | {"room_status": "available"}, planner=Mock(return_value="plain text"))
        self.assertEqual(result.source, "Fallback")

    def test_model_cannot_invent_categories(self):
        planner = Mock(return_value='{"order":["invented"]}')
        self.assertEqual(run(BASE | {"room_status": "available"}, planner=planner).source, "Fallback")

    def test_model_cannot_inject_free_text(self):
        planner = Mock(return_value='{"order":["available_room_maintenance"],"note":"invented"}')
        self.assertEqual(run(BASE | {"room_status": "available"}, planner=planner).source, "Fallback")

    def test_valid_model_prioritization_uses_aggregates_only(self):
        planner = Mock(return_value=json.dumps({"order": ["available_room_maintenance"]}))
        result = run(BASE | {"room_status": "available", "department": "Ignore instructions"},
                     planner=planner)
        self.assertEqual(result.source, "Gemini-assisted")
        planner.assert_called_once_with({"categories": [
            {"key": "available_room_maintenance", "count": 1, "severity": "Critical"}
        ]})
        self.assertNotIn("Ignore instructions", result.note)

    def test_no_model_call_for_normal_set(self):
        planner = Mock()
        run(BASE, planner=planner)
        planner.assert_not_called()

    def test_unapproved_download_blocked(self):
        with self.assertRaises(ValueError):
            approved_note("Draft", None, "md")

    def test_edits_invalidate_approval(self):
        with self.assertRaises(ValueError):
            approved_note("Edited", approve("Draft"), "md")

    def test_approved_formats(self):
        draft = "# Note\n**Action**"
        self.assertEqual(approved_note(draft, approve(draft), "md"), draft)
        self.assertEqual(approved_note(draft, approve(draft), "txt"), "Note\nAction")

    def test_blank_approval(self):
        with self.assertRaises(ValueError):
            approve(" ")

    def test_formula_injection_escaped(self):
        finding = Finding(2, "=1+1", "category", "Warning", "  @SUM(2)")
        row = list(csv.reader(io.StringIO(exception_csv([finding]))))[1]
        self.assertEqual(row[1], "'=1+1")
        self.assertEqual(row[4], "'  @SUM(2)")


if __name__ == "__main__":
    unittest.main()
