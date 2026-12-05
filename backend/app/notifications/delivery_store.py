"""Delivery tracking, atomic claim, bounded retries, and deduplication."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .email_service import EmailDeliveryResult
from .scheduler import DueReminder, EligibleTaskRecord

MAX_DELIVERY_ATTEMPTS = 3


def compute_backoff_seconds(attempt_count: int) -> int:
    return min(900, 60 * (2 ** max(0, attempt_count - 1)))


@dataclass
class DeliveryRecord:
    reminder_key: str
    user_id: str
    task_id: str
    threshold: str
    canonical_deadline: str
    status: str  # "CLAIMED" | "SENT" | "AMBIGUOUS" | "FAILED" | "CANCELLED"
    attempt_count: int = 1
    next_retry_at: datetime | None = None
    provider: str | None = None
    provider_message_id: str | None = None
    error_code: str | None = None
    claimed_at: datetime | None = None
    sent_at: datetime | None = None


class InMemoryReminderStore:
    """Thread-safe in-memory ReminderStore for unit and concurrency tests."""

    def __init__(self, records: list[EligibleTaskRecord] | None = None):
        self._lock = threading.Lock()
        self._records: list[EligibleTaskRecord] = list(records or [])
        self.deliveries: dict[str, DeliveryRecord] = {}

    def set_records(self, records: list[EligibleTaskRecord]) -> None:
        with self._lock:
            self._records = list(records)

    def list_eligible_tasks(self, *, limit: int) -> list[EligibleTaskRecord]:
        with self._lock:
            return list(self._records[:limit])

    def claim_delivery(self, reminder: DueReminder, *, now: datetime) -> bool:
        now_utc = now.astimezone(timezone.utc)
        with self._lock:
            existing = self.deliveries.get(reminder.reminder_key)
            if existing is None:
                self.deliveries[reminder.reminder_key] = DeliveryRecord(
                    reminder_key=reminder.reminder_key,
                    user_id=reminder.user_id,
                    task_id=reminder.task_id,
                    threshold=reminder.threshold,
                    canonical_deadline=reminder.canonical_deadline,
                    status="CLAIMED",
                    attempt_count=1,
                    claimed_at=now_utc,
                )
                return True

            if existing.status in ("SENT", "CLAIMED", "AMBIGUOUS", "CANCELLED"):
                return False

            if existing.status == "FAILED":
                if existing.attempt_count >= MAX_DELIVERY_ATTEMPTS:
                    return False
                if existing.next_retry_at and now_utc < existing.next_retry_at:
                    return False
                existing.status = "CLAIMED"
                existing.attempt_count += 1
                existing.claimed_at = now_utc
                return True

            return False

    def record_outcome(
        self,
        reminder_key: str,
        result: EmailDeliveryResult,
        *,
        now: datetime,
    ) -> None:
        now_utc = now.astimezone(timezone.utc)
        with self._lock:
            rec = self.deliveries[reminder_key]
            rec.provider = result.provider
            rec.provider_message_id = result.provider_message_id
            rec.error_code = result.error_code
            if result.status == "SENT":
                rec.status = "SENT"
                rec.sent_at = now_utc
                rec.next_retry_at = None
            elif result.status == "AMBIGUOUS":
                rec.status = "AMBIGUOUS"
                rec.next_retry_at = None
            else:
                rec.status = "FAILED"
                if rec.attempt_count < MAX_DELIVERY_ATTEMPTS:
                    rec.next_retry_at = now_utc + timedelta(
                        seconds=compute_backoff_seconds(rec.attempt_count)
                    )
                else:
                    rec.next_retry_at = None
