-- Persistent delivery tracking for automatic email deadline reminders.
-- Service-role / worker only; RLS enabled with no client policies.

create table if not exists public.email_reminder_deliveries (
  delivery_id uuid primary key default gen_random_uuid(),
  reminder_key text not null unique,
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id uuid not null references public.academic_tasks(task_id) on delete cascade,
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
  updated_at timestamptz not null default now()
);

create index if not exists idx_email_reminder_deliveries_retry
  on public.email_reminder_deliveries (status, next_retry_at)
  where status = 'FAILED';

alter table public.email_reminder_deliveries enable row level security;
