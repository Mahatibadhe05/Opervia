from dataclasses import dataclass
from datetime import date

from pydantic import BaseModel, ConfigDict


COLUMNS = ("record_id", "department", "room_id", "kind", "status",
           "due_date", "priority", "room_status")
STATUSES = {
    "maintenance": {"open", "in_progress", "resolved"},
    "housekeeping": {"pending", "in_progress", "completed"},
    "payment": {"outstanding", "paid"},
    "incident": {"open", "investigating", "resolved"},
}


@dataclass(frozen=True)
class Record:
    record_id: str
    department: str
    room_id: str
    kind: str
    status: str
    due_date: date
    priority: str
    room_status: str


@dataclass(frozen=True)
class Finding:
    row: int
    record_id: str
    category: str
    severity: str
    detail: str


class NotePlan(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True)
    order: list[str]
