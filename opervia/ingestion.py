import csv
import io
import zipfile
from pathlib import Path

import pandas as pd
from openpyxl import load_workbook

MAX_BYTES = 5 * 1024 * 1024
MAX_EXPANDED = 32 * 1024 * 1024
MAX_ROWS = 10000
MAX_COLUMNS = 64


class InputError(ValueError):
    pass


def _table(rows):
    header = next(rows, None)
    if not header:
        raise InputError("Spreadsheet has no header.")
    if len(header) > MAX_COLUMNS:
        raise InputError("Spreadsheet has too many columns.")
    columns = [str(cell).strip().lower() if cell is not None else "" for cell in header]
    if "" in columns or len(set(columns)) != len(columns):
        raise InputError("Column names must be unique and nonblank.")
    data = []
    for row_number, row in enumerate(rows, 2):
        if row_number > MAX_ROWS + 1:
            raise InputError("Spreadsheet exceeds 10,000 data rows.")
        if any(cell is not None and str(cell).strip() for cell in row):
            data.append((row_number, row))
    if not data:
        raise InputError("Spreadsheet has no data records.")
    return columns, data


def ingest(name, content):
    if not content or len(content) > MAX_BYTES:
        raise InputError("Upload must contain data and be at most 5 MiB.")
    suffix = Path(name).suffix.lower()
    try:
        if suffix == ".csv":
            stream = io.StringIO(content.decode("utf-8-sig"), newline="")
            return _table(iter(csv.reader(stream, strict=True)))
        if suffix == ".xlsx":
            with zipfile.ZipFile(io.BytesIO(content)) as archive:
                if sum(item.file_size for item in archive.infolist()) > MAX_EXPANDED:
                    raise InputError("Expanded workbook exceeds 32 MiB.")
            workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=False)
            try:
                sheet = workbook.worksheets[0]
                if (sheet.max_column or 0) > MAX_COLUMNS:
                    raise InputError("Spreadsheet has too many columns.")
                return _table(iter(sheet.iter_rows(values_only=True)))
            finally:
                workbook.close()
    except InputError:
        raise
    except Exception as error:
        raise InputError("Unable to read spreadsheet. Check the format and encoding.") from error
    raise InputError("Upload a CSV or XLSX file.")


def findings_frame(findings):
    return pd.DataFrame(
        (vars(finding) for finding in findings),
        columns=["row", "record_id", "category", "severity", "detail"],
    )
