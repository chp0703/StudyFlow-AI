"""Delivery tracking, atomic claim, bounded retries, and deduplication."""

from __future__ import annotations

import threading
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from .email_service import EmailDeliveryResult
from .scheduler import (
    DueReminder,
    EligibleTaskRecord,
    evaluate_due_reminders,
    resolve_canonical_deadline,
)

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

    def list_eligible_tasks(
        self, *, limit: int, now: datetime | None = None
    ) -> list[EligibleTaskRecord]:
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        with self._lock:
            eligible: list[EligibleTaskRecord] = []
            for r in self._records:
                due = evaluate_due_reminders([r], now=now_utc, batch_size=1)
                if not due:
                    continue
                d = self.deliveries.get(due[0].reminder_key)
                if d is not None:
                    if d.status in ("SENT", "CLAIMED", "AMBIGUOUS", "CANCELLED"):
                        continue
                    if d.status == "FAILED" and d.attempt_count >= MAX_DELIVERY_ATTEMPTS:
                        continue
                    if d.status == "FAILED" and d.next_retry_at and now_utc < d.next_retry_at:
                        continue
                eligible.append(r)
                if len(eligible) >= limit:
                    break
            return eligible

    def revalidate_reminder(
        self, reminder: DueReminder, *, now: datetime
    ) -> DueReminder | None:
        now_utc = now.astimezone(timezone.utc)
        with self._lock:
            for r in self._records:
                if r.user_id == reminder.user_id and r.task_id == reminder.task_id:
                    due = evaluate_due_reminders([r], now=now_utc, batch_size=1)
                    if not due:
                        return None
                    fresh = due[0]
                    if (
                        fresh.canonical_deadline != reminder.canonical_deadline
                        or fresh.threshold != reminder.threshold
                    ):
                        return None
                    return fresh
            return None

    def cancel_delivery(self, reminder_key: str, *, now: datetime) -> None:
        with self._lock:
            rec = self.deliveries.get(reminder_key)
            if rec:
                rec.status = "CANCELLED"
                rec.next_retry_at = None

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


class PostgresReminderStore:
    """Persistent PostgreSQL ReminderStore using atomic INSERT ... ON CONFLICT claims."""

    def __init__(self, dsn: str):
        self.dsn = dsn

    def _connect(self):
        import psycopg

        return psycopg.connect(self.dsn)

    def list_eligible_tasks(
        self, *, limit: int, now: datetime | None = None
    ) -> list[EligibleTaskRecord]:
        now_utc = (now or datetime.now(timezone.utc)).astimezone(timezone.utc)
        sql = """
            select
                t.user_id::text,
                u.email,
                (u.email_confirmed_at is not null) as email_verified,
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'enabled')::boolean, false) as email_enabled,
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'deadline_24h')::boolean, true) as email_deadline_24h,
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'deadline_1h')::boolean, true) as email_deadline_1h,
                t.task_id::text,
                t.title,
                t.status,
                t.deadline_at,
                t.deadline_precision,
                t.deadline_date::text
            from app_private.academic_tasks t
            join auth.users u on u.id = t.user_id
            left join app_private.notification_states ns on ns.user_id = t.user_id
            where t.status not in ('COMPLETED', 'CANCELLED')
              and u.email_confirmed_at is not null
              and u.email is not null
              and coalesce((ns.state -> 'preferences' -> 'email' ->> 'enabled')::boolean, false) = true
              and t.deadline_at > %s - interval '1 hour'
              and t.deadline_at <= %s + interval '25 hours'
              and not exists (
                select 1
                from app_private.email_reminder_deliveries d
                where d.user_id = t.user_id
                  and d.task_id = t.task_id
                  and d.canonical_deadline = case
                    when t.deadline_precision = 'DATE' and t.deadline_date is not null
                      then 'DATE:' || t.deadline_date::text
                    else 'DT:' || to_char(t.deadline_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"+00:00"')
                  end
                  and d.threshold = case
                    when t.deadline_at <= %s + interval '1 hour' then '1h'
                    else '24h'
                  end
                  and (
                    d.status in ('SENT', 'CLAIMED', 'AMBIGUOUS', 'CANCELLED')
                    or (d.status = 'FAILED' and d.attempt_count >= %s)
                    or (d.status = 'FAILED' and d.next_retry_at is not null and d.next_retry_at > %s)
                  )
              )
            order by t.deadline_at asc, t.task_id asc
            limit %s
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, (now_utc, now_utc, now_utc, MAX_DELIVERY_ATTEMPTS, now_utc, limit))
            rows = cur.fetchall()
        return [
            EligibleTaskRecord(
                user_id=row[0],
                email=row[1],
                email_verified=bool(row[2]),
                email_enabled=bool(row[3]),
                email_deadline_24h=bool(row[4]),
                email_deadline_1h=bool(row[5]),
                task_id=row[6],
                title=row[7],
                status=row[8],
                deadline_at=row[9],
                deadline_precision=row[10],
                deadline_date=row[11],
            )
            for row in rows
        ]

    def claim_delivery(self, reminder: DueReminder, *, now: datetime) -> bool:
        now_utc = now.astimezone(timezone.utc)
        sql = """
            insert into app_private.email_reminder_deliveries (
                reminder_key, user_id, task_id, threshold, canonical_deadline,
                status, attempt_count, claimed_at, updated_at
            )
            values (%s, %s::uuid, %s::uuid, %s, %s, 'CLAIMED', 1, %s, %s)
            on conflict (reminder_key) do update
            set
                status = 'CLAIMED',
                attempt_count = app_private.email_reminder_deliveries.attempt_count + 1,
                claimed_at = excluded.claimed_at,
                updated_at = excluded.updated_at
            where app_private.email_reminder_deliveries.status = 'FAILED'
              and app_private.email_reminder_deliveries.attempt_count < %s
              and (
                app_private.email_reminder_deliveries.next_retry_at is null
                or app_private.email_reminder_deliveries.next_retry_at <= excluded.claimed_at
              )
            returning delivery_id
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                sql,
                (
                    reminder.reminder_key,
                    reminder.user_id,
                    reminder.task_id,
                    reminder.threshold,
                    reminder.canonical_deadline,
                    now_utc,
                    now_utc,
                    MAX_DELIVERY_ATTEMPTS,
                ),
            )
            row = cur.fetchone()
            conn.commit()
            return row is not None

    def revalidate_reminder(
        self, reminder: DueReminder, *, now: datetime
    ) -> DueReminder | None:
        now_utc = now.astimezone(timezone.utc)
        sql = """
            select
                t.user_id::text,
                u.email,
                (u.email_confirmed_at is not null),
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'enabled')::boolean, false),
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'deadline_24h')::boolean, true),
                coalesce((ns.state -> 'preferences' -> 'email' ->> 'deadline_1h')::boolean, true),
                t.task_id::text,
                t.title,
                t.status,
                t.deadline_at,
                t.deadline_precision,
                t.deadline_date::text
            from app_private.academic_tasks t
            join auth.users u on u.id = t.user_id
            left join app_private.notification_states ns on ns.user_id = t.user_id
            where t.user_id = %s::uuid
              and t.task_id = %s::uuid
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, (reminder.user_id, reminder.task_id))
            row = cur.fetchone()
        if not row:
            return None
        rec = EligibleTaskRecord(
            user_id=row[0],
            email=row[1],
            email_verified=bool(row[2]),
            email_enabled=bool(row[3]),
            email_deadline_24h=bool(row[4]),
            email_deadline_1h=bool(row[5]),
            task_id=row[6],
            title=row[7],
            status=row[8],
            deadline_at=row[9],
            deadline_precision=row[10],
            deadline_date=row[11],
        )
        due = evaluate_due_reminders([rec], now=now_utc, batch_size=1)
        if not due:
            return None
        fresh = due[0]
        if (
            fresh.canonical_deadline != reminder.canonical_deadline
            or fresh.threshold != reminder.threshold
        ):
            return None
        return fresh

    def cancel_delivery(self, reminder_key: str, *, now: datetime) -> None:
        now_utc = now.astimezone(timezone.utc)
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                """
                update app_private.email_reminder_deliveries
                set status = 'CANCELLED',
                    next_retry_at = null,
                    updated_at = %s
                where reminder_key = %s
                """,
                (now_utc, reminder_key),
            )
            conn.commit()

    def record_outcome(
        self,
        reminder_key: str,
        result: EmailDeliveryResult,
        *,
        now: datetime,
    ) -> None:
        now_utc = now.astimezone(timezone.utc)
        with self._connect() as conn, conn.cursor() as cur:
            if result.status == "SENT":
                cur.execute(
                    """
                    update app_private.email_reminder_deliveries
                    set status = 'SENT',
                        provider = %s,
                        provider_message_id = %s,
                        error_code = null,
                        sent_at = %s,
                        next_retry_at = null,
                        updated_at = %s
                    where reminder_key = %s
                    """,
                    (
                        result.provider,
                        result.provider_message_id,
                        now_utc,
                        now_utc,
                        reminder_key,
                    ),
                )
            elif result.status == "AMBIGUOUS":
                cur.execute(
                    """
                    update app_private.email_reminder_deliveries
                    set status = 'AMBIGUOUS',
                        provider = %s,
                        error_code = %s,
                        next_retry_at = null,
                        updated_at = %s
                    where reminder_key = %s
                    """,
                    (result.provider, result.error_code, now_utc, reminder_key),
                )
            else:
                cur.execute(
                    """
                    update app_private.email_reminder_deliveries
                    set status = 'FAILED',
                        provider = %s,
                        error_code = %s,
                        next_retry_at = case
                            when attempt_count < %s then %s + (least(900, 60 * power(2, greatest(0, attempt_count - 1))) * interval '1 second')
                            else null
                        end,
                        updated_at = %s
                    where reminder_key = %s
                    """,
                    (
                        result.provider,
                        result.error_code,
                        MAX_DELIVERY_ATTEMPTS,
                        now_utc,
                        now_utc,
                        reminder_key,
                    ),
                )
            conn.commit()
