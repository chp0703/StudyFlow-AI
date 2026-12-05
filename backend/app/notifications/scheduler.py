"""Server-side deadline reminder eligibility and scheduling logic."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

VN_TZ = ZoneInfo("Asia/Ho_Chi_Minh")


@dataclass(frozen=True)
class EligibleTaskRecord:
    user_id: str
    email: str | None
    email_verified: bool
    email_enabled: bool
    email_deadline_24h: bool
    email_deadline_1h: bool
    task_id: str
    title: str
    status: str
    deadline_at: datetime
    deadline_precision: str
    deadline_date: str | None


@dataclass(frozen=True)
class DueReminder:
    reminder_key: str
    user_id: str
    email: str
    task_id: str
    task_title: str
    threshold: str  # "24h" | "1h"
    canonical_deadline: str
    deadline_at: datetime
    deadline_precision: str
    deadline_date: str | None
    remaining_seconds: float


def resolve_canonical_deadline(
    deadline_at: datetime,
    precision: str,
    deadline_date: str | None,
) -> tuple[datetime, str]:
    if precision == "DATE" and deadline_date:
        year, month, day = (int(p) for p in deadline_date.split("-"))
        next_midnight = datetime(year, month, day, 0, 0, 0, tzinfo=VN_TZ) + timedelta(
            days=1
        )
        return next_midnight.astimezone(timezone.utc), f"DATE:{deadline_date}"
    utc_dt = deadline_at.astimezone(timezone.utc)
    return utc_dt, f"DT:{utc_dt.isoformat()}"


def build_reminder_key(
    user_id: str,
    task_id: str,
    threshold: str,
    canonical_deadline: str,
) -> str:
    return f"{user_id}:{task_id}:{threshold}:{canonical_deadline}"


def evaluate_due_reminders(
    records: list[EligibleTaskRecord],
    *,
    now: datetime,
    batch_size: int = 50,
) -> list[DueReminder]:
    """Evaluate which tasks are currently due for a 24h or 1h email reminder."""
    now_utc = now.astimezone(timezone.utc)
    due: list[DueReminder] = []

    for rec in records:
        if len(due) >= batch_size:
            break
        if rec.status in ("COMPLETED", "CANCELLED"):
            continue
        if not rec.email_verified or not rec.email:
            continue
        if not rec.email_enabled:
            continue

        deadline_utc, canonical = resolve_canonical_deadline(
            rec.deadline_at, rec.deadline_precision, rec.deadline_date
        )
        remaining = (deadline_utc - now_utc).total_seconds()
        if remaining <= 0 or remaining > 24 * 3600:
            continue

        # Coalesce into the most urgent active threshold so missed 24h windows
        # do not flood the user when the task is already within 1h.
        if remaining <= 3600:
            threshold = "1h"
            if not rec.email_deadline_1h:
                continue
        else:
            threshold = "24h"
            if not rec.email_deadline_24h:
                continue

        due.append(
            DueReminder(
                reminder_key=build_reminder_key(
                    rec.user_id, rec.task_id, threshold, canonical
                ),
                user_id=rec.user_id,
                email=rec.email,
                task_id=rec.task_id,
                task_title=rec.title,
                threshold=threshold,
                canonical_deadline=canonical,
                deadline_at=deadline_utc,
                deadline_precision=rec.deadline_precision,
                deadline_date=rec.deadline_date,
                remaining_seconds=remaining,
            )
        )

    return due
