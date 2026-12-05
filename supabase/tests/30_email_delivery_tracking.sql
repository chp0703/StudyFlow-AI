begin;
select plan(6);

select has_table(
  'app_private',
  'email_reminder_deliveries',
  'app_private.email_reminder_deliveries exists'
);

select col_is_unique(
  'app_private',
  'email_reminder_deliveries',
  'reminder_key',
  'reminder_key has unique constraint'
);

select is(
  (
    select relrowsecurity and relforcerowsecurity
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'app_private'
      and c.relname = 'email_reminder_deliveries'
  ),
  true,
  'RLS and FORCE RLS are enabled on email_reminder_deliveries'
);

select ok(
  not has_table_privilege('anon', 'app_private.email_reminder_deliveries', 'SELECT'),
  'anon cannot SELECT email_reminder_deliveries'
);

select ok(
  not has_table_privilege('authenticated', 'app_private.email_reminder_deliveries', 'SELECT'),
  'authenticated cannot SELECT email_reminder_deliveries'
);

select ok(
  has_table_privilege('service_role', 'app_private.email_reminder_deliveries', 'INSERT'),
  'service_role can INSERT email_reminder_deliveries'
);

select * from finish();
rollback;
