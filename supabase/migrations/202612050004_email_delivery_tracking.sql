-- Persistent delivery tracking for automatic email deadline reminders.
-- Private schema, service_role only; RLS + FORCE RLS enabled with no client access.

create table if not exists app_private.email_reminder_deliveries (
  delivery_id uuid primary key default gen_random_uuid(),
  reminder_key text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null,
  threshold text not null check (threshold in ('24h', '1h')),
  canonical_deadline text not null,
  status text not null check (status in ('CLAIMED', 'SENT', 'AMBIGUOUS', 'FAILED', 'CANCELLED')),
  attempt_count integer not null default 1 check (attempt_count >= 1),
  next_retry_at timestamptz null,
  provider text null,
  provider_message_id text null,
  error_code text null,
  claimed_at timestamptz not null default now(),
  sent_at timestamptz null,
  updated_at timestamptz not null default now(),
  constraint email_reminder_deliveries_task_owner_fkey
    foreign key (user_id, task_id)
    references app_private.academic_tasks(user_id, task_id)
    on delete cascade
);

create index if not exists idx_email_reminder_deliveries_retry
  on app_private.email_reminder_deliveries (status, next_retry_at)
  where status = 'FAILED';

create index if not exists idx_email_reminder_deliveries_user_task
  on app_private.email_reminder_deliveries (user_id, task_id);

alter table app_private.email_reminder_deliveries enable row level security;
alter table app_private.email_reminder_deliveries force row level security;

revoke all on table app_private.email_reminder_deliveries from public, anon, authenticated;
grant select, insert, update, delete on table app_private.email_reminder_deliveries to service_role;
