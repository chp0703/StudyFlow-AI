-- Question drafts from a shared material: a material uploaded in conversation A is used in a brand-new
-- conversation B (regression: B had no conversation record, so generation failed). Rolled back after test.
begin;
select no_plan();
set local search_path = public, extensions;

-- A = ...0003 (upload), B = ...0005 (fresh assessment workspace).
create function pg_temp.s_call(
    op text, args jsonb, conv uuid, ikey text default 'sm-child-key-000001',
    uid uuid default 'd3300000-0000-4000-8000-000000000001', approval jsonb default null, aref jsonb default null
) returns jsonb language plpgsql as $$
declare
    res jsonb; stamp timestamptz := clock_timestamp(); body jsonb; payload text;
    req jsonb := jsonb_build_object(
        'contract_version', '1.0.1', 'schema_version', '1.1', 'request_id', 'sm-req',
        'operation', op, 'arguments', args, 'attestation', null,
        'execution_context', jsonb_build_object(
            'conversation_id', conv, 'idempotency_key', ikey, 'approval_action', approval, 'action_reference', aref,
            'trusted_context', jsonb_build_object(
                'request_id', 'sm-req', 'message_id', 'd3300000-0000-4000-8000-000000000004',
                'principal', jsonb_build_object('user_id', uid),
                'timezone', 'Asia/Ho_Chi_Minh', 'locale', 'vi-VN', 'received_at', app_private.iso(stamp))));
begin
    if not app_private.rpc_is_read(op) then
        body := jsonb_build_object(
            'v', 1, 'key_id', 'sm-test-key', 'user_id', uid, 'rpc', op, 'request_id', 'sm-req',
            'request_digest', encode(extensions.digest(convert_to(app_private.canonical_json(req - 'attestation'), 'UTF8'), 'sha256'), 'hex'),
            'issued_at', app_private.iso(stamp), 'expires_at', app_private.iso(stamp + interval '60 seconds'));
        payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(body), 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=');
        req := jsonb_set(req, '{attestation}', jsonb_build_object(
            'key_id', 'sm-test-key', 'payload', payload,
            'signature', encode(extensions.hmac(convert_to(payload, 'UTF8'), decode(repeat('44', 32), 'hex'), 'sha256'), 'hex')));
    end if;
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
end $$;

create function pg_temp.s_draft(owner uuid, conv uuid) returns jsonb language sql as $$
    select jsonb_build_object(
        'assessment_version', '1.0.0', 'question_id', 'd3300000-0000-4000-8000-000000000031',
        'user_id', owner, 'conversation_id', conv, 'material_id', 'd3300000-0000-4000-8000-000000000010',
        'version', 1, 'topic', 'Xác suất', 'question_type', 'MCQ', 'stem', 'Kỳ vọng E(X) là gì?',
        'options', jsonb_build_array(
            jsonb_build_object('option_id', 'A', 'text', 'Tổng có trọng số'),
            jsonb_build_object('option_id', 'B', 'text', 'Phương sai')),
        'answer_key', 'A', 'explanation', 'Theo trang 1.',
        'source_chunk_ids', jsonb_build_array('d3300000-0000-4000-8000-000000000020'),
        'status', 'DRAFT', 'model', 'deepseek-chat', 'prompt_version', 'f2-question-v1',
        'verified_at', null, 'created_at', '2026-12-07T08:00:00Z', 'updated_at', '2026-12-07T08:00:00Z')
$$;

create function pg_temp.s_create(owner uuid, conv uuid, ikey text) returns jsonb language sql as $$
    select pg_temp.s_call('create_question_drafts', jsonb_build_object(
        'conversation_id', conv, 'material_id', 'd3300000-0000-4000-8000-000000000010',
        'action_id', 'd3300000-0000-4000-8000-000000000041',
        'generation_params', jsonb_build_object('topic', 'Xác suất', 'question_type', 'MCQ', 'count', 1),
        'drafts', jsonb_build_array(pg_temp.s_draft(owner, conv))
    ), conv, ikey, owner)
$$;

create function pg_temp.s_context(action_id uuid) returns jsonb language sql as $$
    select pg_temp.s_call('get_workflow_context', jsonb_build_object(
        'conversation_id', 'd3300000-0000-4000-8000-000000000005', 'action_id', action_id, 'message_id', null
    ), 'd3300000-0000-4000-8000-000000000005')
$$;

insert into auth.users(id) values ('d3300000-0000-4000-8000-000000000001'), ('d3300000-0000-4000-8000-000000000002');
insert into app_private.rpc_attestation_keys(key_id, key_material, not_before, not_after)
values ('sm-test-key', decode(repeat('44', 32), 'hex'), clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour');

select is(
    pg_temp.s_call('store_assessment_material', jsonb_build_object(
        'conversation_id', 'd3300000-0000-4000-8000-000000000003',
        'material_id', 'd3300000-0000-4000-8000-000000000010',
        'filename', 'notes.md', 'mime_type', 'text/markdown', 'size_bytes', 200,
        'sha256', repeat('c', 64), 'page_count', 1,
        'char_count', length('Kỳ vọng E(X) là tổng giá trị nhân xác suất.'),
        'topics', jsonb_build_array('Xác suất'),
        'chunks', jsonb_build_array(jsonb_build_object(
            'chunk_id', 'd3300000-0000-4000-8000-000000000020',
            'material_id', 'd3300000-0000-4000-8000-000000000010',
            'user_id', 'd3300000-0000-4000-8000-000000000001',
            'page', 1, 'topic', 'Xác suất', 'chunk_index', 0,
            'text', 'Kỳ vọng E(X) là tổng giá trị nhân xác suất.',
            'created_at', '2026-12-07T08:00:00Z'))
    ), 'd3300000-0000-4000-8000-000000000003') ->> 'outcome',
    'COMMITTED', 'material is uploaded in conversation A');

select is(pg_temp.s_context(null) #>> '{error,code}', 'ENTITY_NOT_FOUND',
    'conversation B is unknown before generating (the backend treats this as nothing pending)');

select is(
    pg_temp.s_create('d3300000-0000-4000-8000-000000000002', 'd3300000-0000-4000-8000-000000000006',
        'sm-foreign-key-00001') #>> '{error,code}',
    'ENTITY_NOT_FOUND', 'another user cannot draft from this material');
select is(
    (select count(*) from app_private.conversation_records where conversation_id = 'd3300000-0000-4000-8000-000000000006'),
    0::bigint, 'a rejected request registers no conversation');

select is(
    pg_temp.s_create('d3300000-0000-4000-8000-000000000001', 'd3300000-0000-4000-8000-000000000005',
        'sm-create-key-000001') ->> 'outcome',
    'DRAFTED', 'drafts are created in a fresh conversation from the shared material');

select is(
    jsonb_array_length(pg_temp.s_context('d3300000-0000-4000-8000-000000000041')
        #> '{data,selected_action,last_presentation,presentation,question_drafts,items}'),
    1, 'the backend can reload the pending action it just created');

select is(
    pg_temp.s_call('verify_question_drafts', jsonb_build_object(
        'conversation_id', 'd3300000-0000-4000-8000-000000000005',
        'action_id', 'd3300000-0000-4000-8000-000000000041',
        'expected_action_version', 1,
        'question_ids', jsonb_build_array('d3300000-0000-4000-8000-000000000031'),
        'decision', 'APPROVE'
    ), 'd3300000-0000-4000-8000-000000000005', 'sm-approve-key-00001', 'd3300000-0000-4000-8000-000000000001',
    jsonb_build_object(
        'approval_action_id', 'd3300000-0000-4000-8000-000000000051',
        'user_id', 'd3300000-0000-4000-8000-000000000001',
        'target_type', 'PENDING_ACTION', 'target_id', 'd3300000-0000-4000-8000-000000000041', 'target_version', 1,
        'decision', 'APPROVE', 'source', 'UI', 'source_message_id', null, 'created_at', '2026-12-07T08:01:00Z'),
    jsonb_build_object(
        'action_id', 'd3300000-0000-4000-8000-000000000041', 'action_version', 1,
        'target_type', 'PENDING_ACTION', 'target_id', 'd3300000-0000-4000-8000-000000000041', 'target_version', 1)
    ) ->> 'outcome',
    'COMMITTED', 'the user can approve those drafts in conversation B');

select * from finish();
rollback;
