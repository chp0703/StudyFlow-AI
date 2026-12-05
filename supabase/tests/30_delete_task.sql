-- delete_task pgTAP: the owner soft-cancels their task, replays are idempotent, other users cannot touch it,
-- and the RPC owner can update only the cancel columns. Rolled back after test.
begin;
select no_plan();
set local search_path = public, extensions;

create function pg_temp.d_req(op text, args jsonb, uid uuid, idem text) returns jsonb language sql as $$
    select jsonb_build_object(
        'contract_version', '1.0.1', 'schema_version', '1.1', 'request_id', 'd-pgtap-request',
        'operation', op, 'arguments', args, 'attestation', null,
        'execution_context', jsonb_build_object(
            'conversation_id', null, 'idempotency_key', idem, 'approval_action', null, 'action_reference', null,
            'trusted_context', jsonb_build_object(
                'request_id', 'd-pgtap-request', 'message_id', 'd3000000-0000-4000-8000-000000000099',
                'principal', jsonb_build_object('user_id', uid), 'timezone', 'Asia/Ho_Chi_Minh', 'locale', 'vi-VN',
                'received_at', app_private.iso(clock_timestamp()))))
$$;

create function pg_temp.d_sign(req jsonb) returns jsonb language plpgsql as $$
declare
    stamp timestamptz := clock_timestamp();
    body jsonb;
    payload text;
begin
    body := jsonb_build_object('v', 1, 'key_id', 'd-test-key',
        'user_id', req #>> '{execution_context,trusted_context,principal,user_id}',
        'rpc', req ->> 'operation', 'request_id', req ->> 'request_id',
        'request_digest', encode(extensions.digest(convert_to(app_private.canonical_json(req - 'attestation'), 'UTF8'), 'sha256'), 'hex'),
        'issued_at', app_private.iso(stamp), 'expires_at', app_private.iso(stamp + interval '60 seconds'));
    payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(body), 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=');
    return jsonb_set(req, '{attestation}', jsonb_build_object('key_id', 'd-test-key', 'payload', payload,
        'signature', encode(extensions.hmac(convert_to(payload, 'UTF8'), decode(repeat('66', 32), 'hex'), 'sha256'), 'hex')));
end
$$;

create function pg_temp.d_delete(task uuid, uid uuid, idem text) returns jsonb language plpgsql as $$
declare
    res jsonb;
    req jsonb := pg_temp.d_sign(pg_temp.d_req('delete_task',
        jsonb_build_object('task_id', task, 'fingerprint', repeat('a', 64)), uid, idem));
begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', uid::text, true);
    set local role authenticated;
    begin
        res := app_api.delete_task(req);
    exception when others then
        res := jsonb_build_object('sqlstate', sqlstate, 'message', sqlerrm);
    end;
    reset role;
    return res;
end
$$;

insert into auth.users(id) values ('d3000000-0000-4000-8000-000000000001'), ('d3000000-0000-4000-8000-000000000002');
insert into app_private.rpc_attestation_keys(key_id, key_material, not_before, not_after)
values ('d-test-key', decode(repeat('66', 32), 'hex'), clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour');
insert into app_private.user_profiles(user_id, timezone, locale, scheduling_policy)
values ('d3000000-0000-4000-8000-000000000001', 'Asia/Ho_Chi_Minh', 'vi',
    '{"min_block_minutes":25,"max_block_minutes":90,"allow_short_final_block":true,"max_daily_minutes":240,"break_minutes":10}');
-- FK checks are skipped only while seeding the task (it has no candidate row).
set local session_replication_role = replica;
insert into app_private.academic_tasks(task_id, user_id, candidate_id, title, start_at, deadline_at, deadline_precision,
    deadline_timezone, estimated_minutes, remaining_minutes)
values ('d3000000-0000-4000-8000-0000000000a1', 'd3000000-0000-4000-8000-000000000001', gen_random_uuid(),
    'nnt', now(), now() + interval '3 days', 'DATETIME', 'Asia/Ho_Chi_Minh', 60, 60);
set local session_replication_role = origin;

-- 1. Least privilege: the RPC owner may update only the cancel columns.
select ok(has_column_privilege('sf_rpc_owner', 'app_private.academic_tasks', 'status', 'UPDATE'),
    'RPC owner can update task status');
select ok(not has_column_privilege('sf_rpc_owner', 'app_private.academic_tasks', 'title', 'UPDATE'),
    'RPC owner cannot rewrite task content');

-- 2. Another user cannot cancel the task.
select is(pg_temp.d_delete('d3000000-0000-4000-8000-0000000000a1', 'd3000000-0000-4000-8000-000000000002',
    'delete-key-other-0001') #>> '{error,code}', 'ENTITY_NOT_FOUND', 'another user cannot delete the task');

-- 3. The owner cancels it (regression: this returned INTERNAL_ERROR before the UPDATE grant).
select is(pg_temp.d_delete('d3000000-0000-4000-8000-0000000000a1', 'd3000000-0000-4000-8000-000000000001',
    'delete-key-owner-0001') ->> 'outcome', 'COMMITTED', 'the owner deletes the task');
select is((select status || ':' || remaining_minutes from app_private.academic_tasks
    where task_id = 'd3000000-0000-4000-8000-0000000000a1'), 'CANCELLED:0', 'the task is soft-cancelled');

-- 4. A retry with the same key replays the stored result.
select is(pg_temp.d_delete('d3000000-0000-4000-8000-0000000000a1', 'd3000000-0000-4000-8000-000000000001',
    'delete-key-owner-0001') #>> '{data,replayed}', 'true', 'a retry replays the receipt');

select * from finish();
rollback;
