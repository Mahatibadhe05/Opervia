"""Write independently annotated scenario fixtures. Run from the project root."""
import csv
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1] / "data"
REFERENCE = "2026-12-05"
PAST, FUTURE = "2026-12-04", "2026-12-06"

# Each scenario declares its expected labels directly, without importing detection code.
SCENARIOS = [
    ("maintenance", "open", PAST, "medium", "occupied", "overdue_maintenance"),
    ("maintenance", "in_progress", FUTURE, "high", "available", "available_room_maintenance"),
    ("maintenance", "open", PAST, "high", "available",
     "overdue_maintenance;available_room_maintenance"),
    ("maintenance", "resolved", PAST, "high", "available", ""),
    ("maintenance", "open", REFERENCE, "medium", "out_of_service", ""),
    ("housekeeping", "pending", PAST, "medium", "occupied", "overdue_housekeeping"),
    ("housekeeping", "in_progress", REFERENCE, "medium", "available", ""),
    ("housekeeping", "completed", PAST, "low", "available", ""),
    ("payment", "outstanding", PAST, "medium", "n/a", "overdue_payment"),
    ("payment", "outstanding", FUTURE, "low", "n/a", ""),
    ("payment", "paid", PAST, "low", "n/a", ""),
    ("incident", "open", FUTURE, "high", "occupied", "high_priority_incident"),
    ("incident", "investigating", PAST, "high", "out_of_service", "high_priority_incident"),
    ("incident", "resolved", PAST, "high", "occupied", ""),
    ("incident", "open", PAST, "medium", "occupied", ""),
    ("maintenance", "completed", PAST, "high", "available", "inconsistent_status"),
    ("housekeeping", "pending", "2026-02-30", "medium", "occupied", "invalid_date"),
    ("payment", "outstanding", "", "medium", "n/a", "missing_value;invalid_date"),
    ("incident", "open", REFERENCE, "urgent", "occupied", "invalid_priority"),
    ("maintenance", "in_progress", FUTURE, "medium", "occupied", ""),
]
DEPARTMENTS = {"maintenance": "Engineering", "housekeeping": "Rooms Care",
               "payment": "Revenue Desk", "incident": "Guest Operations"}


def main():
    ROOT.mkdir(exist_ok=True)
    with (ROOT / "sample_operations.csv").open("w", newline="", encoding="utf-8") as sample, (
        ROOT / "ground_truth.csv"
    ).open("w", newline="", encoding="utf-8") as truth:
        operations, labels = csv.writer(sample), csv.writer(truth)
        operations.writerow(("record_id", "department", "room_id", "kind", "status",
                             "due_date", "priority", "room_status"))
        labels.writerow(("row", "record_id", "expected_categories"))
        for index in range(100):
            kind, status, due, priority, room_status, expected = SCENARIOS[index % len(SCENARIOS)]
            identifier = f"OP-{index + 1:03}"
            if index in (98, 99):
                identifier = "OP-099"
                expected = ";".join(filter(None, (expected, "duplicate_record")))
            operations.writerow((identifier, DEPARTMENTS[kind], f"H-{201 + index % 28}",
                                 kind, status, due, priority, room_status))
            labels.writerow((index + 2, identifier, expected))


if __name__ == "__main__":
    main()
