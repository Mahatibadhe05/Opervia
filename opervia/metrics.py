from collections import Counter


def calculate(row_count, valid, findings):
    affected = {finding.row for finding in findings}
    critical = {finding.row for finding in findings if finding.severity == "Critical"}
    return {
        "rows": row_count,
        "valid_rows": len(valid),
        "invalid_rows": row_count - len(valid),
        "normal_rows": row_count - len(affected),
        "affected_rows": len(affected),
        "severity": {"Critical": len(critical), "Warning": len(affected - critical),
                     "Normal": row_count - len(affected)},
        "categories": dict(Counter(finding.category for finding in findings)),
        "findings": len(findings),
    }
