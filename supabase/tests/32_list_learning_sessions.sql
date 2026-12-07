-- list_learning_sessions pgTAP: the read resolves and returns the caller's sessions (regression: it always
-- failed with INTERNAL_ERROR because a subquery record was passed to learning_session_json). Rolled back after test.
begin;
select no_plan();
set local search_path = public, extensions;

create function pg_temp.l_list(uid uuid, statuses jsonb) returns jsonb language plpgsql as $$
declare
    res jsonb;
    req jsonb := jsonb_build_object(
        'contract_version', '1.0.1', 'schema_version', '1.1', 'request_id', 'l-pgtap-request',
        'operation', 'list_learning_sessions', 'arguments', jsonb_build_object('status_filter', statuses, 'limit', 1),
        'attestation', null,
        'execution_context', jsonb_build_object(
            'conversation_id', null, 'idempotency_key', null, 'approval_action', null, 'action_reference', null,
            'trusted_context', jsonb_build_object(
                'request_id', 'l-pgtap-request', 'message_id', 'd3100000-0000-4000-8000-000000000099',
                'principal', jsonb_build_object('user_id', uid), 'timezone', 'Asia/Ho_Chi_Minh', 'locale', 'vi-VN',
                'received_at', app_private.iso(clock_timestamp()))));
begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', uid::text, true);
    set local role authenticated;
    begin
        res := app_api.list_learning_sessions(req);
    exception when others then
        res := jsonb_build_object('sqlstate', sqlstate, 'message', sqlerrm);
    end;
    reset role;
    return res;
end
$$;

insert into auth.users(id) values ('d3100000-0000-4000-8000-000000000001');

select is(pg_temp.l_list('d3100000-0000-4000-8000-000000000001', '["ACTIVE","SUMMARY_PENDING"]') ->> 'outcome',
    'READ', 'listing sessions with a status filter is a READ, not INTERNAL_ERROR');
select is(pg_temp.l_list('d3100000-0000-4000-8000-000000000001', '[]') #>> '{data,items}',
    '[]', 'a user without sessions gets an empty list');

select * from finish();
rollback;
