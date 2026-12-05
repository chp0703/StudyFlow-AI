from __future__ import annotations

import os
import threading
import unittest
import uuid
from datetime import datetime, timedelta, timezone

import httpx
import psycopg

from backend.app.notifications.delivery_store import PostgresReminderStore
from backend.app.notifications.email_service import SmtpEmailProvider
from backend.app.notifications.worker import EmailReminderWorker

DSN = os.environ.get("TEST_DATABASE_URL", "")
SMTP_HOST = os.environ.get("TEST_SMTP_HOST", "")
SMTP_PORT = int(os.environ.get("TEST_SMTP_PORT", "0"))
MAILPIT_API = os.environ.get("TEST_MAILPIT_API", "")


@unittest.skipUnless(
    DSN and SMTP_HOST and SMTP_PORT and MAILPIT_API,
    "Requires explicit TEST_DATABASE_URL, TEST_SMTP_HOST, TEST_SMTP_PORT, and TEST_MAILPIT_API",
)
class EmailReminderPostgresMailpitE2ETests(unittest.TestCase):

    def setUp(self) -> None:
        self.user_id = str(uuid.uuid4())
        self.task_id = str(uuid.uuid4())
        self.email = f"e2e-{self.user_id[:8]}@studyflow.local"
        self.now = datetime.now(timezone.utc).replace(microsecond=0)
        self.deadline = self.now + timedelta(hours=10)

        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                insert into auth.users (id, email, email_confirmed_at)
                values (%s::uuid, %s, %s)
                """,
                (self.user_id, self.email, self.now),
            )
            cur.execute(
                """
                insert into app_private.user_profiles (user_id, locale)
                values (%s::uuid, 'vi-VN')
                """,
                (self.user_id,),
            )
            cur.execute(
                """
                insert into app_private.notification_states (user_id, state)
                values (
                    %s::uuid,
                    jsonb_build_object(
                        'read_ids', '[]'::jsonb,
                        'dismissed_ids', '[]'::jsonb,
                        'snoozed', '[]'::jsonb,
                        'schedule_updates', '[]'::jsonb,
                        'preferences', jsonb_build_object(
                            'enabled', true,
                            'deadline_24h', true,
                            'deadline_1h', true,
                            'deadline_due', true,
                            'deadline_overdue', true,
                            'session_reminder', true,
                            'schedule_updates', true,
                            'email', jsonb_build_object(
                                'enabled', true,
                                'deadline_24h', true,
                                'deadline_1h', true
                            )
                        )
                    )
                )
                """,
                (self.user_id,),
            )
            candidate_id = str(uuid.uuid4())
            cur.execute(
                """
                insert into app_private.task_candidates (
                    candidate_id, user_id, conversation_id, source_message_id, status
                )
                values (
                    %s::uuid, %s::uuid, gen_random_uuid(), gen_random_uuid(), 'CONFIRMED'
                )
                """,
                (candidate_id, self.user_id),
            )
            cur.execute(
                """
                insert into app_private.academic_tasks (
                    task_id, user_id, candidate_id, title, start_at, deadline_at,
                    deadline_precision, estimated_minutes, remaining_minutes,
                    priority, color, status
                )
                values (
                    %s::uuid, %s::uuid, %s::uuid, %s, %s, %s,
                    'DATETIME', 60, 60, 1, '#5846aa', 'TODO'
                )
                """,
                (
                    self.task_id,
                    self.user_id,
                    candidate_id,
                    "Nộp báo cáo E2E Mailpit",
                    self.now,
                    self.deadline,
                ),
            )
            conn.commit()

    def tearDown(self) -> None:
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                "delete from app_private.academic_tasks where user_id = %s::uuid",
                (self.user_id,),
            )
            cur.execute(
                "delete from app_private.task_candidates where user_id = %s::uuid",
                (self.user_id,),
            )
            cur.execute(
                "delete from app_private.notification_states where user_id = %s::uuid",
                (self.user_id,),
            )
            cur.execute(
                "delete from app_private.user_profiles where user_id = %s::uuid",
                (self.user_id,),
            )
            cur.execute("delete from auth.users where id = %s::uuid", (self.user_id,))
            conn.commit()

    def _mailpit_messages_for_user(self) -> list[dict]:
        with httpx.Client(trust_env=False, timeout=5.0) as client:
            resp = client.get(f"{MAILPIT_API}/api/v1/messages")
            resp.raise_for_status()
            data = resp.json()
        return [
            m
            for m in data.get("messages", [])
            if any(r.get("Address") == self.email for r in m.get("To", []))
        ]

    def test_24h_then_1h_mailpit_delivery_and_concurrent_dedup(self) -> None:
        store = PostgresReminderStore(DSN)
        provider = SmtpEmailProvider(
            SMTP_HOST, SMTP_PORT, "StudyFlow AI <noreply@studyflow.local>"
        )

        # 1. 24h reminder sent to Mailpit
        w1 = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: self.now,
        )
        self.assertEqual(w1.run_once(), 1)
        # 2. Restart / rerun sends 0 duplicates
        self.assertEqual(w1.run_once(), 0)

        msgs = self._mailpit_messages_for_user()
        self.assertEqual(len(msgs), 1)
        self.assertIn("Deadline trong 24 giờ tới", msgs[0]["Subject"])

        # 3. Advance into 1h window and run two concurrent workers
        near_now = self.deadline - timedelta(minutes=30)
        w2 = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: near_now,
        )
        w3 = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: near_now,
        )
        t1 = threading.Thread(target=w2.run_once)
        t2 = threading.Thread(target=w3.run_once)
        t1.start()
        t2.start()
        t1.join()
        t2.join()

        msgs_after = self._mailpit_messages_for_user()
        self.assertEqual(len(msgs_after), 2)
        subjects = [m["Subject"] for m in msgs_after]
        self.assertTrue(any("Sắp đến hạn nộp bài" in s for s in subjects))

        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                select threshold, status
                from app_private.email_reminder_deliveries
                where user_id = %s::uuid and task_id = %s::uuid
                order by threshold asc
                """,
                (self.user_id, self.task_id),
            )
            rows = cur.fetchall()
        self.assertEqual(rows, [("1h", "SENT"), ("24h", "SENT")])

    def test_reschedule_opt_out_and_completed_exclusion(self) -> None:
        store = PostgresReminderStore(DSN)
        provider = SmtpEmailProvider(
            SMTP_HOST, SMTP_PORT, "StudyFlow AI <noreply@studyflow.local>"
        )
        worker = EmailReminderWorker(
            store=store,
            provider=provider,
            app_base_url="http://localhost:5173",
            clock=lambda: self.now,
        )
        # 1. Send original reminder; non-deadline edits retain its identity.
        self.assertEqual(worker.run_once(), 1)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.academic_tasks
                set title = 'Tiêu đề đã sửa', description = 'Mô tả đã sửa',
                    priority = 0.5, color = '#112233'
                where task_id = %s::uuid
                """,
                (self.task_id,),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 0)

        # 2. A changed canonical deadline permits exactly one new reminder.
        new_deadline = self.now + timedelta(hours=8)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.academic_tasks
                set deadline_at = %s
                where task_id = %s::uuid
                """,
                (new_deadline, self.task_id),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 1)
        self.assertEqual(worker.run_once(), 0)

        # 3. Reschedule to a fresh unsent deadline, then opt-out -> 0 sent.
        opt_out_deadline = self.now + timedelta(hours=9)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.academic_tasks
                set deadline_at = %s
                where task_id = %s::uuid
                """,
                (opt_out_deadline, self.task_id),
            )
            cur.execute(
                """
                update app_private.notification_states
                set state = jsonb_set(state, '{preferences,email,enabled}', 'false'::jsonb)
                where user_id = %s::uuid
                """,
                (self.user_id,),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 0)

        # 4. Re-enable, reschedule, and complete -> no reminder. Reopening the
        # same canonical deadline follows normal dedup and sends only once.
        completed_deadline = self.now + timedelta(hours=7)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.notification_states
                set state = jsonb_set(state, '{preferences,email,enabled}', 'true'::jsonb)
                where user_id = %s::uuid
                """,
                (self.user_id,),
            )
            cur.execute(
                """
                update app_private.academic_tasks
                set deadline_at = %s,
                    status = 'COMPLETED',
                    remaining_minutes = 0
                where task_id = %s::uuid
                """,
                (completed_deadline, self.task_id),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 0)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.academic_tasks
                set status = 'TODO', remaining_minutes = estimated_minutes
                where task_id = %s::uuid
                """,
                (self.task_id,),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 1)
        self.assertEqual(worker.run_once(), 0)

        # 5. Cancellation remains terminal for reminder eligibility.
        cancelled_deadline = self.now + timedelta(hours=6)
        with psycopg.connect(DSN) as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.academic_tasks
                set deadline_at = %s, status = 'CANCELLED', remaining_minutes = 0
                where task_id = %s::uuid
                """,
                (cancelled_deadline, self.task_id),
            )
            conn.commit()
        self.assertEqual(worker.run_once(), 0)

        self.assertEqual(len(self._mailpit_messages_for_user()), 3)
