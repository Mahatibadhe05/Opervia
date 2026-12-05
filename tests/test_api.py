import csv
import io
import json
import os
import unittest
from datetime import date
from email.parser import BytesParser
from unittest.mock import Mock, patch

import api
from opervia.ingestion import MAX_BYTES
from opervia.orchestrator import analyze


class _FakeSocket:
    """In-memory socket shim for exercising AnalysisHandler without TCP ports."""

    def __init__(self, raw_request: bytes):
        self._rfile = io.BytesIO(raw_request)
        self.wfile = io.BytesIO()
        self.timeout = None

    def makefile(self, mode: str, *args, **kwargs):
        return self._rfile if "r" in mode else self.wfile

    def settimeout(self, value):
        self.timeout = value

    def sendall(self, data: bytes):
        self.wfile.write(data)

    def close(self):
        pass


def _call_handler(method: str, path: str, body: bytes | None = None, headers: dict | None = None):
    hdrs = dict(headers or {})
    if body is not None and "Content-Length" not in hdrs:
        hdrs["Content-Length"] = str(len(body))
    head = f"{method} {path} HTTP/1.1\r\nHost: 127.0.0.1:8765\r\n"
    for k, v in hdrs.items():
        head += f"{k}: {v}\r\n"
    raw_req = head.encode("utf-8") + b"\r\n" + (body or b"")
    sock = _FakeSocket(raw_req)
    api.AnalysisHandler(sock, ("127.0.0.1", 12345), None)
    raw_resp = sock.wfile.getvalue()
    header_blob, _, resp_body = raw_resp.partition(b"\r\n\r\n")
    status_line, _, header_lines = header_blob.partition(b"\r\n")
    status_code = int(status_line.split()[1])
    parsed_headers = BytesParser().parsebytes(header_lines)
    return status_code, dict(parsed_headers.items()), resp_body


class ApiAndSecurityTests(unittest.TestCase):
    def setUp(self):
        self.store = api.RunStore()
        self.sample_bytes = api.SAMPLE.read_bytes()

    def test_deterministic_vs_fallback_source(self):
        csv_bytes = (
            b"record_id,department,room_id,kind,status,due_date,priority,room_status\n"
            b"T-1,Engineering,H-101,maintenance,open,2026-12-04,high,available\n"
        )
        det = analyze("test.csv", csv_bytes, date(2026, 12, 5), planner=None)
        self.assertEqual(det.source, "Deterministic")

        fb = analyze("test.csv", csv_bytes, date(2026, 12, 5), planner=Mock(side_effect=TimeoutError("timeout")))
        self.assertEqual(fb.source, "Fallback")

        gem = analyze(
            "test.csv",
            csv_bytes,
            date(2026, 12, 5),
            planner=Mock(return_value=json.dumps({"order": ["available_room_maintenance", "overdue_maintenance"]})),
        )
        self.assertEqual(gem.source, "Gemini-assisted")

    def test_build_analysis_fields_and_non_duplicated_findings(self):
        payload = api.build_analysis(
            api.SAMPLE.name,
            self.sample_bytes,
            date(2026, 12, 5),
            sample=True,
            property_name="Grand   Test\nHotel",
            use_gemini=False,
            store=self.store,
        )
        self.assertEqual(payload["propertyName"], "Grand Test Hotel")
        self.assertEqual(payload["noteSource"], "Deterministic")
        self.assertFalse(payload["useGemini"])
        self.assertIsInstance(payload["logs"], list)
        self.assertGreater(len(payload["logs"]), 0)
        self.assertEqual(payload["summary"]["invalidRows"], 21)
        self.assertIn("overdue_maintenance", payload["categories"])
        self.assertNotIn("approvalHash", payload["executiveNote"])

        first_attention = next(r for r in payload["reviews"] if r["findings"])
        self.assertNotIn("approvalHash", first_attention["managementNote"])
        for finding in first_attention["findings"]:
            self.assertNotEqual(finding["summary"], finding["recommendedAction"])

    def test_filename_and_param_sanitization(self):
        self.assertEqual(api.sanitize_filename("../../etc/ops.csv"), "ops.csv")
        self.assertEqual(api.sanitize_filename(r"C:\Users\secret\ops.xlsx"), "ops.xlsx")
        with self.assertRaises(api.ApiError):
            api.sanitize_filename(".env")
        with self.assertRaises(api.ApiError):
            api.sanitize_filename("../../secret.txt")
        with self.assertRaises(api.ApiError):
            api.parse_analysis_date("20261205")
        with self.assertRaises(api.ApiError):
            api.parse_analysis_date("2026-02-30")
        with self.assertRaises(api.ApiError):
            api.parse_bool_flag("maybe")

    def test_gemini_opt_in_mocked_and_missing_key_fallback(self):
        planner = Mock(
            return_value=json.dumps(
                {
                    "order": [
                        "available_room_maintenance",
                        "high_priority_incident",
                        "overdue_maintenance",
                        "overdue_housekeeping",
                        "overdue_payment",
                        "invalid_date",
                        "inconsistent_status",
                        "invalid_priority",
                        "missing_value",
                        "duplicate_record",
                    ]
                }
            )
        )
        payload = api.build_analysis(
            api.SAMPLE.name,
            self.sample_bytes,
            date(2026, 12, 5),
            sample=True,
            use_gemini=True,
            planner=planner,
            store=self.store,
        )
        self.assertEqual(payload["noteSource"], "Gemini-assisted")
        planner.assert_called_once()

        # Missing GEMINI_API_KEY fails locally inside gemini_plan without any network call
        with patch.dict(os.environ, {"GEMINI_API_KEY": ""}, clear=False):
            fallback_payload = api.build_analysis(
                api.SAMPLE.name,
                self.sample_bytes,
                date(2026, 12, 5),
                sample=True,
                use_gemini=True,
                store=self.store,
            )
        self.assertFalse(fallback_payload["geminiConfigured"])
        self.assertEqual(fallback_payload["noteSource"], "Fallback")
        self.assertTrue(any("gemini configuration missing" in entry.lower() for entry in fallback_payload["logs"]))

    def test_gemini_failure_classification_redacts_secrets(self):
        from google.genai import errors as genai_errors

        csv_bytes = (
            b"record_id,department,room_id,kind,status,due_date,priority,room_status\n"
            b"T-1,Engineering,H-101,maintenance,open,2026-12-04,high,available\n"
        )
        api_err = genai_errors.APIError(
            429,
            {"error": {"code": 429, "status": "RESOURCE_EXHAUSTED", "message": "secret_leak_xyz"}},
        )
        cases = [
            (api_err, "HTTP 429 RESOURCE_EXHAUSTED"),
            (TimeoutError("secret_timeout"), "timed out"),
            ("plain text", "schema-invalid JSON"),
            ('{"order":["invented"]}', "invalid category plan"),
        ]
        for outcome, expected_frag in cases:
            planner = Mock(side_effect=outcome) if isinstance(outcome, Exception) else Mock(return_value=outcome)
            result = analyze("t.csv", csv_bytes, date(2026, 12, 5), planner=planner)
            self.assertEqual(result.source, "Fallback")
            joined = " ".join(result.logs)
            self.assertIn(expected_frag, joined)
            self.assertNotIn("secret_leak_xyz", joined)
            self.assertNotIn("secret_timeout", joined)


class ApiHttpHandlerTests(unittest.TestCase):
    def test_approval_gating_invalidations_and_formula_safe_csv(self):
        csv_body = (
            b"record_id,department,room_id,kind,status,due_date,priority,room_status\n"
            b"OP-1,Engineering,H-101,maintenance,open,2026-12-04,high,available\n"
            b"OP-2,=SUM(1+1),H-102,housekeeping,pending,2026-12-04,medium,occupied\n"
        )
        status, headers, raw = _call_handler(
            "POST",
            r"/api/v1/analyses/upload?analysis_date=2026-12-05&filename=C:\tmp\ops.csv&property_name=Harbor%20Inn",
            body=csv_body,
            headers={"Content-Type": "text/csv"},
        )
        self.assertEqual(status, 200)
        self.assertEqual(headers.get("X-Content-Type-Options"), "nosniff")
        self.assertEqual(headers.get("X-Frame-Options"), "DENY")
        run_data = json.loads(raw.decode("utf-8"))
        run_id = run_data["runId"]
        self.assertEqual(run_data["propertyName"], "Harbor Inn")
        self.assertEqual(run_data["uploadedFileName"], "ops.csv")
        self.assertEqual(run_data["noteSource"], "Deterministic")

        # Raw findings CSV works without executive note approval and escapes formulas
        status, _, csv_out = _call_handler("GET", f"/api/v1/analyses/{run_id}/exports/findings.csv")
        self.assertEqual(status, 200)
        rows = list(csv.reader(io.StringIO(csv_out.decode("utf-8"))))
        self.assertEqual(rows[0], ["row", "record_id", "category", "severity", "detail"])
        self.assertGreaterEqual(len(rows), 3)

        # Unapproved executive & record exports are blocked with 409
        for blocked_path in (
            f"/api/v1/analyses/{run_id}/exports/note?format=md",
            f"/api/v1/analyses/{run_id}/exports/note?format=txt",
            f"/api/v1/analyses/{run_id}/exports/brief.md",
            f"/api/v1/analyses/{run_id}/exports/reviews/2?format=md",
        ):
            st, _, err_raw = _call_handler("GET", blocked_path)
            self.assertEqual(st, 409)
            self.assertIn("Approve", json.loads(err_raw)["error"])

        # Approve executive note -> md, txt, brief.md succeed
        st, _, app_raw = _call_handler(
            "POST",
            f"/api/v1/analyses/{run_id}/note/approval",
            body=json.dumps({"approvalStatus": "approved"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(app_raw)["executiveNote"]["approvalStatus"], "approved")

        for allowed_path in (
            f"/api/v1/analyses/{run_id}/exports/note?format=md",
            f"/api/v1/analyses/{run_id}/exports/note?format=txt",
            f"/api/v1/analyses/{run_id}/exports/brief.md",
        ):
            st, _, _ = _call_handler("GET", allowed_path)
            self.assertEqual(st, 200)

        # Edit executive note -> invalidates approval and blocks export again
        st, _, edit_raw = _call_handler(
            "PATCH",
            f"/api/v1/analyses/{run_id}/note",
            body=json.dumps({"body": run_data["executiveNote"]["body"] + "\nEdited"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 200)
        self.assertEqual(json.loads(edit_raw)["executiveNote"]["approvalStatus"], "draft")
        st, _, _ = _call_handler("GET", f"/api/v1/analyses/{run_id}/exports/note?format=md")
        self.assertEqual(st, 409)

        # Approve individual record note -> export md/txt succeed; edit -> blocks again
        st, _, _ = _call_handler(
            "POST",
            f"/api/v1/analyses/{run_id}/reviews/2/approval",
            body=json.dumps({"approvalStatus": "approved"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 200)
        st, _, _ = _call_handler("GET", f"/api/v1/analyses/{run_id}/exports/reviews/2?format=txt")
        self.assertEqual(st, 200)
        st, _, _ = _call_handler(
            "PATCH",
            f"/api/v1/analyses/{run_id}/reviews/2/note",
            body=json.dumps({"body": "Changed action"}).encode("utf-8"),
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 200)
        st, _, _ = _call_handler("GET", f"/api/v1/analyses/{run_id}/exports/reviews/2?format=md")
        self.assertEqual(st, 409)

    def test_malformed_requests_oversized_and_static_traversal(self):
        # Static traversal & hidden file protection
        for unsafe_path in ("/.env", "/../.env", "/%2e%2e/api.py", "/C:/Windows/win.ini"):
            st, _, _ = _call_handler("GET", unsafe_path)
            self.assertEqual(st, 403)

        # Unsupported format
        st, _, _ = _call_handler(
            "POST",
            "/api/v1/analyses/upload?analysis_date=2026-12-05&filename=bad.pdf",
            body=b"%PDF-1.4",
        )
        self.assertEqual(st, 400)

        # Empty upload
        st, _, _ = _call_handler(
            "POST",
            "/api/v1/analyses/upload?analysis_date=2026-12-05&filename=empty.csv",
            body=b"",
        )
        self.assertEqual(st, 400)

        # Oversized Content-Length
        st, _, _ = _call_handler(
            "POST",
            "/api/v1/analyses/upload?analysis_date=2026-12-05&filename=big.csv",
            body=b"a",
            headers={"Content-Length": str(MAX_BYTES + 1)},
        )
        self.assertEqual(st, 413)

        # Malformed JSON on note PATCH
        st, _, latest_raw = _call_handler("GET", "/api/v1/analyses/latest?analysis_date=2026-12-05")
        self.assertEqual(st, 200)
        run_id = json.loads(latest_raw)["runId"]
        st, _, _ = _call_handler(
            "PATCH",
            f"/api/v1/analyses/{run_id}/note",
            body=b"{not json",
            headers={"Content-Type": "application/json"},
        )
        self.assertEqual(st, 400)


if __name__ == "__main__":
    unittest.main()
