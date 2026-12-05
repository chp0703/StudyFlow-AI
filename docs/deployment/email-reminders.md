# Email Deadline Reminders — Deployment & Local Verification

## Required Environment Variables

```env
# Disabled by default; set true only when worker + provider are configured
EMAIL_REMINDERS_ENABLED=false
EMAIL_PROVIDER=smtp # smtp | resend
EMAIL_FROM="StudyFlow AI <noreply@studyflow.local>"
EMAIL_SMTP_HOST=127.0.0.1
EMAIL_SMTP_PORT=11025
RESEND_API_KEY=
EMAIL_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres
APP_BASE_URL=http://localhost:5173
EMAIL_WORKER_INTERVAL_SECONDS=120
EMAIL_WORKER_BATCH_SIZE=50
```

## Isolated Local Verification

Use a dedicated, isolated Supabase instance (separate `project_id` and non-conflicting ports) and an isolated Mailpit container. Never run E2E tests against your primary development or production database.

1. Start an isolated Mailpit container:
   ```bash
   docker run -d --rm --name studyflow-mailpit-e2e -p 11025:1025 -p 18025:8025 axllent/mailpit:latest
   ```
2. Run the E2E integration test with explicit isolated environment variables:
   ```bash
   TEST_DATABASE_URL=postgresql://postgres:postgres@127.0.0.1:54322/postgres \
   TEST_SMTP_HOST=127.0.0.1 \
   TEST_SMTP_PORT=11025 \
   TEST_MAILPIT_API=http://127.0.0.1:18025 \
   .venv/bin/python -m unittest backend/tests/integration/test_email_reminder_e2e.py -v
   ```

## Production Hosting Notes

- The background worker runs inside FastAPI `lifespan` (`backend/app/main.py`) when `EMAIL_REMINDERS_ENABLED=true` and `EMAIL_DATABASE_URL` is set.
- Deploy on an always-on container/VM (not serverless/sleeping functions) so periodic 1–5 minute checks run reliably even when the frontend is closed.
- Set `EMAIL_PROVIDER=resend` and `RESEND_API_KEY` with a verified sending domain for production delivery.

## Confirmed Task Lifecycle

Reminder identity is `(user_id, task_id, threshold, canonical_deadline)`. Editing a title, description, priority or color therefore does not create a second reminder. A deadline change creates a new identity and the worker revalidates the task immediately before delivery, making an older unsent identity ineligible. `COMPLETED` and `CANCELLED` tasks are excluded; a reopened task is evaluated against the current canonical deadline and existing delivery history. Email opt-out remains authoritative.

For local QA, make task changes through the Planner UI or authenticated `PATCH /v1/tasks/{task_id}` endpoint. Do not update `app_private.academic_tasks` directly outside isolated integration fixtures.
