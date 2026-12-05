from __future__ import annotations

import unittest
from datetime import datetime, timezone

from backend.app.notifications.scheduler import (
    EligibleTaskRecord,
    evaluate_due_reminders,
)

NOW = datetime(2026, 12, 5, 3, 0, 0, tzinfo=timezone.utc)  # 10:00 +07:00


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


class EmailSchedulerTests(unittest.TestCase):
    def test_evaluates_24h_and_1h_thresholds_and_coalesces(self) -> None:
        records = [
            make_record(
                task_id="t-24h",
                deadline_at=datetime(2026, 12, 5, 15, 0, 0, tzinfo=timezone.utc),
            ),
            make_record(
                task_id="t-1h",
                deadline_at=datetime(2026, 12, 5, 3, 45, 0, tzinfo=timezone.utc),
            ),
            make_record(
                task_id="t-far",
                deadline_at=datetime(2026, 12, 8, 3, 0, 0, tzinfo=timezone.utc),
            ),
        ]
        due = evaluate_due_reminders(records, now=NOW)
        self.assertEqual(len(due), 2)
        by_task = {d.task_id: d.threshold for d in due}
        self.assertEqual(by_task["t-24h"], "24h")
        self.assertEqual(by_task["t-1h"], "1h")

    def test_excludes_unverified_disabled_completed_and_cancelled(self) -> None:
        records = [
            make_record(task_id="t-unverified", email_verified=False),
            make_record(task_id="t-disabled", email_enabled=False),
            make_record(task_id="t-done", status="COMPLETED"),
            make_record(task_id="t-cancel", status="CANCELLED"),
            make_record(
                task_id="t-no-24h",
                email_deadline_24h=False,
                deadline_at=datetime(2026, 12, 5, 15, 0, 0, tzinfo=timezone.utc),
            ),
        ]
        due = evaluate_due_reminders(records, now=NOW)
        self.assertEqual(due, [])

    def test_date_precision_uses_vietnam_next_midnight(self) -> None:
        # 2026-12-05 DATE -> 2026-12-06T00:00:00+07:00 = 2026-12-05T17:00:00Z (14h from NOW)
        rec = make_record(
            task_id="t-date",
            deadline_precision="DATE",
            deadline_date="2026-12-05",
        )
        due = evaluate_due_reminders([rec], now=NOW)
        self.assertEqual(len(due), 1)
        self.assertEqual(due[0].threshold, "24h")
        self.assertEqual(due[0].canonical_deadline, "DATE:2026-12-05")
        self.assertEqual(
            due[0].deadline_at,
            datetime(2026, 12, 5, 17, 0, 0, tzinfo=timezone.utc),
        )

    def test_bounded_batch_size(self) -> None:
        records = [make_record(task_id=f"t-{i}") for i in range(10)]
        due = evaluate_due_reminders(records, now=NOW, batch_size=3)
        self.assertEqual(len(due), 3)
