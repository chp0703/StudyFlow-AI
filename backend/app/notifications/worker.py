"""Periodic background worker for email deadline reminders."""

from __future__ import annotations

import logging
import threading
from datetime import datetime, timezone
from typing import Callable, Protocol

from .email_service import EmailDeliveryResult, EmailPayload, EmailProvider
from .scheduler import DueReminder, EligibleTaskRecord, evaluate_due_reminders
from .templates import render_deadline_reminder_email

log = logging.getLogger("studyflow.email_worker")


class ReminderStore(Protocol):
    def list_eligible_tasks(
        self, *, limit: int, now: datetime | None = None
    ) -> list[EligibleTaskRecord]: ...
    def claim_delivery(self, reminder: DueReminder, *, now: datetime) -> bool: ...
    def revalidate_reminder(
        self, reminder: DueReminder, *, now: datetime
    ) -> DueReminder | None: ...
    def cancel_delivery(self, reminder_key: str, *, now: datetime) -> None: ...
    def record_outcome(
        self,
        reminder_key: str,
        result: EmailDeliveryResult,
        *,
        now: datetime,
    ) -> None: ...


class EmailReminderWorker:
    """Runs periodic reminder checks without depending on browser sessions."""

    def __init__(
        self,
        *,
        store: ReminderStore,
        provider: EmailProvider,
        app_base_url: str,
        interval_seconds: int = 120,
        batch_size: int = 50,
        clock: Callable[[], datetime] | None = None,
    ):
        self.store = store
        self.provider = provider
        self.app_base_url = app_base_url
        self.interval_seconds = max(60, interval_seconds)
        self.batch_size = max(1, batch_size)
        self.clock = clock or (lambda: datetime.now(timezone.utc))
        self._stop_event = threading.Event()
        self._thread: threading.Thread | None = None

    def run_once(self) -> int:
        now = self.clock()
        records = self.store.list_eligible_tasks(limit=self.batch_size * 4, now=now)
        due_list = evaluate_due_reminders(
            records, now=now, batch_size=self.batch_size
        )
        sent_count = 0
        for reminder in due_list:
            if not self.store.claim_delivery(reminder, now=self.clock()):
                continue
            fresh = self.store.revalidate_reminder(reminder, now=self.clock())
            if fresh is None:
                self.store.cancel_delivery(reminder.reminder_key, now=self.clock())
                continue
            reminder = fresh
            rendered = render_deadline_reminder_email(
                task_title=reminder.task_title,
                threshold=reminder.threshold,
                deadline_at=reminder.deadline_at,
                deadline_precision=reminder.deadline_precision,
                deadline_date=reminder.deadline_date,
                remaining_seconds=reminder.remaining_seconds,
                app_base_url=self.app_base_url,
            )
            result = self.provider.send(
                EmailPayload(
                    to_email=reminder.email,
                    subject=rendered.subject,
                    html_body=rendered.html_body,
                    text_body=rendered.text_body,
                    idempotency_key=reminder.reminder_key,
                )
            )
            self.store.record_outcome(
                reminder.reminder_key, result, now=self.clock()
            )
            if result.status == "SENT":
                sent_count += 1
        return sent_count

    def start(self) -> None:
        if self._thread and self._thread.is_alive():
            return
        self._stop_event.clear()
        self._thread = threading.Thread(
            target=self._loop, name="email-reminder-worker", daemon=True
        )
        self._thread.start()

    def stop(self, timeout: float = 5.0) -> None:
        self._stop_event.set()
        if self._thread and self._thread.is_alive():
            self._thread.join(timeout=timeout)

    def _loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                self.run_once()
            except Exception:
                log.exception("Email reminder worker iteration failed")
            self._stop_event.wait(self.interval_seconds)
