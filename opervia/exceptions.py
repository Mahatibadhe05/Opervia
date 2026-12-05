from .schemas import Finding

RULES = {
    "overdue_maintenance": ("Warning", "Triage overdue maintenance requests."),
    "available_room_maintenance": ("Critical", "Review room availability and unresolved maintenance."),
    "overdue_housekeeping": ("Warning", "Reassign or reschedule overdue housekeeping."),
    "overdue_payment": ("Warning", "Review overdue outstanding payments."),
    "high_priority_incident": ("Critical", "Escalate unresolved high-priority incidents."),
}


def detect(records, as_of):
    findings = []
    for row, record in records:
        overdue = record.due_date < as_of
        maintenance = record.kind == "maintenance" and record.status != "resolved"
        flags = {
            "overdue_maintenance": overdue and maintenance,
            "available_room_maintenance": maintenance and record.room_status == "available",
            "overdue_housekeeping": overdue and record.kind == "housekeeping"
            and record.status != "completed",
            "overdue_payment": overdue and record.kind == "payment" and record.status == "outstanding",
            "high_priority_incident": record.kind == "incident" and record.status != "resolved"
            and record.priority == "high",
        }
        for category, applies in flags.items():
            if applies:
                severity, action = RULES[category]
                findings.append(Finding(row, record.record_id, category, severity, action))
    return findings
