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

## Task Lifecycle Eligibility

Reminder identity is `(user_id, task_id, threshold, canonical_deadline)`. A changed deadline creates a new identity, while the worker revalidates current task data immediately before delivery. `COMPLETED` and `CANCELLED` tasks are excluded, and email opt-out remains authoritative. Lifecycle integration tests update isolated database fixtures directly; this PR does not require a task-editing HTTP endpoint.

## Future Planner Merge Compatibility

The Planner Task Management branch uses later migration identifiers `202612050007`–`202612050008` and can merge before this email branch. Before rebasing or merging this branch after Planner, reconcile `contracts/schemas/f1.schema.json` so it contains both Planner task-management definitions and email notification preferences, then generate a new forward contract migration with an identifier later than `202612050008`. Do not reuse or edit an applied migration, and do not let email migrations `005`–`006` replace the newer combined contract bundle. Verify both a clean replay and upgrade paths from each already-applied feature set.
