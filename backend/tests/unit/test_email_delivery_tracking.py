from __future__ import annotations

import threading
import unittest
from datetime import datetime, timedelta, timezone

from backend.app.notifications.delivery_store import (
    InMemoryReminderStore,
    MAX_DELIVERY_ATTEMPTS,
)
from backend.app.notifications.email_service import (
    EmailDeliveryResult,
    EmailPayload,
)
from backend.app.notifications.scheduler import EligibleTaskRecord
from backend.app.notifications.worker import EmailReminderWorker

NOW = datetime(2026, 12, 5, 3, 0, 0, tzinfo=timezone.utc)


def make_record(**overrides) -> EligibleTaskRecord:
    base = {
        "user_id": "u-1",
        "email": "student@example.com",
        "email_verified": True,
        "email_enabled": True,
        "email_deadline_24h": True,
        "email_deadline_1h": True,
        "task_id": "t-1",
        "title": "Nộp báo cáo",
        "status": "TODO",
        "deadline_at": datetime(2026, 12, 5, 13, 0, 0, tzinfo=timezone.utc),
        "deadline_precision": "DATETIME",
        "deadline_date": None,
    }
    base.update(overrides)
    return EligibleTaskRecord(**base)


class FakeProvider:
    name = "fake"

    def __init__(self, statuses: list[str] | None = None):
        self.statuses = list(statuses or ["SENT"])
        self.sent_payloads: list[EmailPayload] = []
        self._lock = threading.Lock()

    def send(self, payload: EmailPayload) -> EmailDeliveryResult:
        with self._lock:
            self.sent_payloads.append(payload)
            status = self.statuses.pop(0) if self.statuses else "SENT"
        return EmailDeliveryResult(
            provider=self.name,
            status=status,
            provider_message_id="msg-1" if status == "SENT" else None,
            error_code="ERR" if status != "SENT" else None,
        )


class DeliveryTrackingTests(unittest.TestCase):
    def test_concurrent_workers_send_exactly_once(self) -> None:
        store = InMemoryReminderStore([make_record()])
        provider = FakeProvider(["SENT", "SENT"])
        w1 = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: NOW,
        )
        w2 = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: NOW,
        )
        t1 = threading.Thread(target=w1.run_once)
        t2 = threading.Thread(target=w2.run_once)
        t1.start()
        t2.start()
        t1.join()
        t2.join()

        self.assertEqual(len(provider.sent_payloads), 1)

    def test_bounded_retries_and_backoff_on_failure(self) -> None:
        clock_now = NOW
        store = InMemoryReminderStore([make_record()])
        provider = FakeProvider(["FAILED", "FAILED", "FAILED", "FAILED"])
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: clock_now,
        )

        # Attempt 1
        worker.run_once()
        # Immediate retry blocked by backoff
        worker.run_once()
        self.assertEqual(len(provider.sent_payloads), 1)

        # Advance past backoff for attempts 2 and 3
        clock_now = clock_now + timedelta(minutes=2)
        worker.run_once()
        clock_now = clock_now + timedelta(minutes=5)
        worker.run_once()
        # Attempt 4 should not run (MAX_DELIVERY_ATTEMPTS = 3)
        clock_now = clock_now + timedelta(minutes=30)
        worker.run_once()
        self.assertEqual(len(provider.sent_payloads), MAX_DELIVERY_ATTEMPTS)

    def test_ambiguous_response_does_not_duplicate_send(self) -> None:
        clock_now = NOW
        store = InMemoryReminderStore([make_record()])
        provider = FakeProvider(["AMBIGUOUS", "SENT"])
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: clock_now,
        )
        worker.run_once()
        clock_now = clock_now + timedelta(minutes=10)
        worker.run_once()
        self.assertEqual(len(provider.sent_payloads), 1)

    def test_batch_starvation_prevented_across_runs(self) -> None:
        records = [make_record(task_id=f"t-{i}") for i in range(5)]
        store = InMemoryReminderStore(records)
        provider = FakeProvider(["SENT"] * 10)
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            batch_size=2,
            clock=lambda: NOW,
        )
        self.assertEqual(worker.run_once(), 2)
        self.assertEqual(worker.run_once(), 2)
        self.assertEqual(worker.run_once(), 1)
        self.assertEqual(worker.run_once(), 0)
        self.assertEqual(len(provider.sent_payloads), 5)

    def test_stale_claimed_record_not_blindly_reclaimed(self) -> None:
        rec = make_record(task_id="t-stale")
        store = InMemoryReminderStore([rec])
        provider = FakeProvider(["SENT"])
        # Simulate a crashed worker that left a CLAIMED record 6 minutes ago
        from backend.app.notifications.delivery_store import DeliveryRecord

        key = "u-1:t-stale:24h:DT:2026-12-05T13:00:00+00:00"
        store.deliveries[key] = DeliveryRecord(
            reminder_key=key,
            user_id="u-1",
            task_id="t-stale",
            threshold="24h",
            canonical_deadline="DT:2026-12-05T13:00:00+00:00",
            status="CLAIMED",
            attempt_count=1,
            claimed_at=NOW - timedelta(minutes=6),
        )
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: NOW,
        )
        self.assertEqual(worker.run_once(), 0)
        self.assertEqual(store.deliveries[key].status, "CLAIMED")
        self.assertEqual(len(provider.sent_payloads), 0)

    def test_same_task_receives_24h_and_then_1h_reminder(self) -> None:
        clock_now = NOW  # 03:00Z, deadline 13:00Z -> 10h away (24h window)
        store = InMemoryReminderStore([make_record(task_id="t-both")])
        provider = FakeProvider(["SENT", "SENT"])
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: clock_now,
        )
        self.assertEqual(worker.run_once(), 1)
        # Advance to 12:30Z (30m before deadline -> 1h window)
        clock_now = datetime(2026, 12, 5, 12, 30, 0, tzinfo=timezone.utc)
        self.assertEqual(worker.run_once(), 1)
        self.assertEqual(len(provider.sent_payloads), 2)
