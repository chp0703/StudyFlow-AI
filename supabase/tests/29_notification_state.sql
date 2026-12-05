-- Notification state pgTAP: per-user last-write-wins storage of read/dismissed/snoozed ids, schedule-update log and preferences. Rolled back after test.
begin;
select no_plan();
set local search_path = public, extensions;

create function pg_temp.n_req(op text, args jsonb, uid uuid, idem text, conv uuid) returns jsonb language sql as $$
    select jsonb_build_object(
        'contract_version', '1.0.1', 'schema_version', '1.1', 'request_id', 'n-pgtap-request',
        'operation', op, 'arguments', args, 'attestation', null,
        'execution_context', jsonb_build_object(
            'conversation_id', conv, 'idempotency_key', idem, 'approval_action', null, 'action_reference', null,
            'trusted_context', jsonb_build_object(
                'request_id', 'n-pgtap-request', 'message_id', 'd6660000-0000-4000-8000-000000000099',
                'principal', jsonb_build_object('user_id', uid), 'timezone', 'Asia/Ho_Chi_Minh', 'locale', 'vi-VN',
                'received_at', app_private.iso(clock_timestamp()))))
$$;

create function pg_temp.n_sign(req jsonb) returns jsonb language plpgsql as $$
declare
    stamp timestamptz := clock_timestamp();
    body jsonb;
    payload text;
begin
    body := jsonb_build_object('v', 1, 'key_id', 'n-test-key',
        'user_id', req #>> '{execution_context,trusted_context,principal,user_id}',
        'rpc', req ->> 'operation', 'request_id', req ->> 'request_id',
        'request_digest', encode(extensions.digest(convert_to(app_private.canonical_json(req - 'attestation'), 'UTF8'), 'sha256'), 'hex'),
        'issued_at', app_private.iso(stamp), 'expires_at', app_private.iso(stamp + interval '60 seconds'));
    payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(body), 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=');
    return jsonb_set(req, '{attestation}', jsonb_build_object('key_id', 'n-test-key', 'payload', payload,
        'signature', encode(extensions.hmac(convert_to(payload, 'UTF8'), decode(repeat('55', 32), 'hex'), 'sha256'), 'hex')));
end
$$;

create function pg_temp.n_call(op text, args jsonb, uid uuid, idem text default null, conv uuid default null)
returns jsonb language plpgsql as $$
declare
    res jsonb;
    req jsonb := pg_temp.n_req(op, args, uid, idem, conv);
begin
    if not app_private.rpc_is_read(op) then req := pg_temp.n_sign(req); end if;
    perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', uid::text, true);
    set local role authenticated;
    begin
        execute format('select app_api.%I($1)', op) into res using req;
    exception when others then
        res := jsonb_build_object('sqlstate', sqlstate, 'message', sqlerrm);
    end;
    reset role;
    return res;
end
$$;

insert into auth.users(id) values ('d6660000-0000-4000-8000-000000000001'), ('d6660000-0000-4000-8000-000000000002');
insert into app_private.rpc_attestation_keys(key_id, key_material, not_before, not_after)
values ('n-test-key', decode(repeat('55', 32), 'hex'), clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour');

create function pg_temp.prefs(enabled boolean default true, email_enabled boolean default false,
    email_24h boolean default true, email_1h boolean default true) returns jsonb language sql as $$
    select jsonb_build_object('enabled', enabled, 'deadline_24h', true, 'deadline_1h', true, 'deadline_due', true,
        'deadline_overdue', true, 'session_reminder', true, 'schedule_updates', true,
        'email', jsonb_build_object('enabled', email_enabled, 'deadline_24h', email_24h, 'deadline_1h', email_1h))
$$;

create function pg_temp.upd(id text, ts bigint) returns jsonb language sql as $$
    select jsonb_build_object('id', id, 'title', 'Lịch cập nhật', 'subject', 's', 'detail', 'd', 'timestamp_ms', ts)
$$;

-- 1. A new user reads the default state.
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,enabled}',
    'true', 'a new user gets the default preferences');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,email,enabled}',
    'false', 'email reminders are opt-in by default');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,email,deadline_24h}',
    'true', 'the 24-hour email reminder threshold is enabled by default');

-- 2. A write is stored as sent and read back by the same user.
select is(pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', '["a","b"]'::jsonb, 'dismissed_ids', '["x"]'::jsonb,
        'snoozed', '[{"id":"a","until_ms":100}]'::jsonb,
        'schedule_updates', jsonb_build_array(pg_temp.upd('u1', 10)), 'preferences', pg_temp.prefs()),
        'd6660000-0000-4000-8000-000000000001') ->> 'outcome',
    'COMMITTED', 'put commits');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #> '{data,read_ids}',
    '["a","b"]'::jsonb, 'get returns what was stored');
select is(pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', '[]'::jsonb, 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb,
        'schedule_updates', '[]'::jsonb, 'preferences', pg_temp.prefs(true, true, false, true)),
        'd6660000-0000-4000-8000-000000000001') ->> 'outcome',
    'COMMITTED', 'email reminder preferences can be saved independently');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,email,enabled}',
    'true', 'email reminder opt-in is persisted');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,email,deadline_24h}',
    'false', 'email reminder thresholds are persisted');

-- 3. A later write replaces the whole document, so removals propagate (e.g. mark unread, undo dismiss).
create temporary table n_res as select pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', '["b"]'::jsonb, 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb,
        'schedule_updates', jsonb_build_array(pg_temp.upd('u2', 20)), 'preferences', pg_temp.prefs(false)),
        'd6660000-0000-4000-8000-000000000001') as r;
select is((select r #> '{data,read_ids}' from n_res), '["b"]'::jsonb, 'an id removed by the client is removed');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #> '{data,dismissed_ids}',
    '[]'::jsonb, 'a dismissal undone by the client is gone');
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000001') #>> '{data,preferences,enabled}',
    'false', 'preferences are stored as sent');
select is((select count(*)::int from app_private.notification_states where user_id = 'd6660000-0000-4000-8000-000000000001'),
    1, 'a user has exactly one state row');

-- 4. The same put again changes nothing (idempotent).
select is(pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', '["b"]'::jsonb, 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb,
        'schedule_updates', jsonb_build_array(pg_temp.upd('u2', 20)), 'preferences', pg_temp.prefs(false)),
        'd6660000-0000-4000-8000-000000000001') #> '{data,read_ids}',
    '["b"]'::jsonb, 'repeating a put is idempotent');

-- 5. The contract bounds the size: 200 ids and 20 log entries pass, one more is rejected.
select is(pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', (select jsonb_agg('r' || g) from generate_series(1, 200) g), 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb,
        'schedule_updates', (select jsonb_agg(pg_temp.upd('l' || g, g)) from generate_series(1, 20) g),
        'preferences', pg_temp.prefs()), 'd6660000-0000-4000-8000-000000000001') ->> 'outcome',
    'COMMITTED', 'the maximum sizes are accepted');
select is(pg_temp.n_call('put_notification_state', jsonb_build_object(
        'read_ids', (select jsonb_agg('r' || g) from generate_series(1, 201) g), 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb,
        'schedule_updates', '[]'::jsonb, 'preferences', pg_temp.prefs()), 'd6660000-0000-4000-8000-000000000001') ->> 'outcome',
    'ERROR', 'more than 200 ids is rejected');

-- 6. Another user sees only their own state.
select is(pg_temp.n_call('get_notification_state', '{}'::jsonb, 'd6660000-0000-4000-8000-000000000002') #> '{data,read_ids}',
    '[]'::jsonb, 'users are isolated');

-- 7. Bodies outside the contract are rejected without writing.
select is(pg_temp.n_call('put_notification_state', jsonb_build_object('read_ids', '[]'::jsonb, 'extra', 1),
        'd6660000-0000-4000-8000-000000000002') ->> 'outcome',
    'ERROR', 'a body outside the contract is rejected');
select is((select count(*)::int from app_private.notification_states where user_id = 'd6660000-0000-4000-8000-000000000002'),
    0, 'a rejected put writes nothing');

select * from finish();
rollback;
