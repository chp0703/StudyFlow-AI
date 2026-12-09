-- F2 B5 pgTAP: quiz_attempts and quiz_responses tables, RLS, VERIFIED-only guard,
-- OMITTED/INVALID is_correct IS NULL invariant, and SUBMITTED immutability.

begin;
select no_plan();
set local search_path = public, extensions;
set local timezone = 'UTC';

-- 1. Schema, RLS, and privilege boundary checks
select ok(to_regclass('app_private.quiz_attempts') is not null, 'quiz_attempts table exists');
select ok(to_regclass('app_private.quiz_responses') is not null, 'quiz_responses table exists');

select ok(
    not exists (
        select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        where n.nspname = 'app_private'
          and c.relname in ('quiz_attempts', 'quiz_responses')
          and (not c.relrowsecurity or not c.relforcerowsecurity)
    ),
    'quiz_attempts and quiz_responses enable and force RLS'
);

select ok(
    not exists (
        select 1
        from pg_class c
        join pg_namespace n on n.oid = c.relnamespace
        cross join pg_roles r
        where n.nspname = 'app_private'
          and c.relname in ('quiz_attempts', 'quiz_responses')
          and r.rolname in ('anon', 'authenticated')
          and has_table_privilege(r.oid, c.oid, 'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
    ),
    'anon and authenticated have no direct privileges on quiz_attempts or quiz_responses'
);

-- 2. Seed local test fixtures (2 users, HMAC key, material, DRAFT + VERIFIED questions)
create function pg_temp.b5_seed() returns text
language plpgsql as $$
begin
    insert into auth.users(id) values
        ('b5000000-0000-4000-8000-000000000001'),
        ('b5000000-0000-4000-8000-000000000002');

    insert into app_private.rpc_attestation_keys (key_id, key_material, not_before, not_after)
    values (
        'b5-local-fixture-only',
        decode('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', 'hex'),
        clock_timestamp() - interval '1 hour',
        clock_timestamp() + interval '1 hour'
    );
    return 'OK';
exception when others then
    return 'SQL_ERROR:' || sqlstate || ':' || sqlerrm;
end $$;

select is(pg_temp.b5_seed(), 'OK', 'seed local fixture users and HMAC key');

create function pg_temp.b5_request(
    p_operation text,
    p_arguments jsonb,
    p_owner uuid default 'b5000000-0000-4000-8000-000000000001',
    p_idem text default 'b5-idempotency-key-0001',
    p_conv uuid default 'b5000000-0000-4000-8000-000000000003',
    p_approval jsonb default null,
    p_action_ref jsonb default null
) returns jsonb
language sql as $$
    select jsonb_build_object(
        'contract_version', '1.0.1',
        'schema_version', '1.1',
        'request_id', 'b5-req-0001',
        'operation', p_operation,
        'arguments', p_arguments,
        'execution_context', jsonb_build_object(
            'conversation_id', p_conv,
            'idempotency_key', p_idem,
            'approval_action', p_approval,
            'action_reference', p_action_ref,
            'trusted_context', jsonb_build_object(
                'request_id', 'b5-req-0001',
                'message_id', 'b5000000-0000-4000-8000-000000000004',
                'principal', jsonb_build_object('user_id', p_owner),
                'received_at', app_private.iso(clock_timestamp()),
                'timezone', 'Asia/Ho_Chi_Minh',
                'locale', 'vi-VN'
            )
        ),
        'attestation', null
    )
$$;

create function pg_temp.b5_sign(p_request jsonb) returns jsonb
language plpgsql as $$
declare
    v_payload_json jsonb;
    v_payload text;
    v_stamp timestamptz := clock_timestamp();
begin
    v_payload_json := jsonb_build_object(
        'v', 1,
        'key_id', 'b5-local-fixture-only',
        'user_id', p_request #>> '{execution_context,trusted_context,principal,user_id}',
        'rpc', p_request ->> 'operation',
        'request_id', p_request ->> 'request_id',
        'request_digest', encode(
            extensions.digest(convert_to(app_private.canonical_json(p_request - 'attestation'), 'UTF8'), 'sha256'),
            'hex'
        ),
        'issued_at', app_private.iso(v_stamp),
        'expires_at', app_private.iso(v_stamp + interval '60 seconds')
    );
    v_payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(v_payload_json), 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=');
    return jsonb_set(
        p_request,
        '{attestation}',
        jsonb_build_object(
            'key_id', 'b5-local-fixture-only',
            'payload', v_payload,
            'signature', encode(
                extensions.hmac(
                    convert_to(v_payload, 'UTF8'),
                    decode('000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f', 'hex'),
                    'sha256'
                ),
                'hex'
            )
        )
    );
end $$;

create function pg_temp.b5_call(
    p_routine text,
    p_request jsonb,
    p_jwt_user uuid default 'b5000000-0000-4000-8000-000000000001'
) returns jsonb
language plpgsql as $$
declare
    v_response jsonb;
begin
    perform set_config(
        'request.jwt.claims',
        jsonb_build_object('sub', p_jwt_user::text, 'role', 'authenticated')::text,
        true
    );
    perform set_config('request.jwt.claim.sub', p_jwt_user::text, true);
    set local role authenticated;
    begin
        execute format('select app_api.%I($1)', p_routine) into v_response using p_request;
    exception when others then
        v_response := jsonb_build_object('sqlstate', sqlstate, 'message', sqlerrm);
    end;
    reset role;
    return v_response;
end $$;

create function pg_temp.b5_draft(
    p_qid uuid,
    p_qtype text default 'MCQ',
    p_answer text default 'B'
) returns jsonb
language sql as $$
    select jsonb_build_object(
        'assessment_version', '1.0.0',
        'question_id', p_qid,
        'user_id', 'b5000000-0000-4000-8000-000000000001',
        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
        'material_id', 'b5000000-0000-4000-8000-000000000101',
        'version', 1,
        'topic', 'Mạng máy tính',
        'question_type', p_qtype,
        'stem', 'Câu hỏi kiểm tra ' || p_qid::text || '?',
        'options', case
            when p_qtype = 'MCQ' then jsonb_build_array(
                jsonb_build_object('option_id', 'A', 'text', 'UDP'),
                jsonb_build_object('option_id', 'B', 'text', 'TCP'),
                jsonb_build_object('option_id', 'C', 'text', 'ICMP'),
                jsonb_build_object('option_id', 'D', 'text', 'ARP')
            )
            else jsonb_build_array(
                jsonb_build_object('option_id', 'TRUE', 'text', 'Đúng'),
                jsonb_build_object('option_id', 'FALSE', 'text', 'Sai')
            )
        end,
        'answer_key', p_answer,
        'explanation', 'Giải thích chuẩn theo trang 1.',
        'source_chunk_ids', jsonb_build_array('b5000000-0000-4000-8000-000000000201'),
        'status', 'DRAFT',
        'model', 'deepseek-chat',
        'prompt_version', 'f2-question-v1',
        'verified_at', null,
        'created_at', '2026-11-18T08:01:00.000000Z',
        'updated_at', '2026-11-18T08:01:00.000000Z'
    )
$$;

-- Store material & verify questions for USER_A
select is(
    (
        pg_temp.b5_call(
            'store_assessment_material',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'store_assessment_material',
                    jsonb_build_object(
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
                        'filename', 'mang.md',
                        'mime_type', 'text/markdown',
                        'size_bytes', 120,
                        'sha256', repeat('a', 64),
                        'page_count', 1,
                        'char_count', length('TCP truyền dữ liệu hướng kết nối, UDP truyền datagram không kết nối.'),
                        'topics', jsonb_build_array('Mạng máy tính'),
                        'chunks', jsonb_build_array(
                            jsonb_build_object(
                                'chunk_id', 'b5000000-0000-4000-8000-000000000201',
                                'material_id', 'b5000000-0000-4000-8000-000000000101',
                                'user_id', 'b5000000-0000-4000-8000-000000000001',
                                'page', 1,
                                'topic', 'Mạng máy tính',
                                'chunk_index', 0,
                                'text', 'TCP truyền dữ liệu hướng kết nối, UDP truyền datagram không kết nối.',
                                'created_at', '2026-11-18T08:00:00.000000Z'
                            )
                        )
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-mat-store-0001'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'store READY material for USER_A'
);

-- Create 3 drafts (Q1, Q2, Q3) in batch 1 and verify Q1, Q2, Q3
select is(
    (
        pg_temp.b5_call(
            'create_question_drafts',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_question_drafts',
                    jsonb_build_object(
                        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'action_id', 'b5000000-0000-4000-8000-000000000401',
                        'generation_params', jsonb_build_object(
                            'topic', 'Mạng máy tính',
                            'question_type', 'MCQ',
                            'count', 3
                        ),
                        'drafts', jsonb_build_array(
                            pg_temp.b5_draft('b5000000-0000-4000-8000-000000000301', 'MCQ', 'B'),
                            pg_temp.b5_draft('b5000000-0000-4000-8000-000000000302', 'TRUE_FALSE', 'TRUE'),
                            pg_temp.b5_draft('b5000000-0000-4000-8000-000000000303', 'MCQ', 'A')
                        )
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-drafts-create-0001'
                )
            )
        ) ->> 'outcome'
    ),
    'DRAFTED',
    'create 3 question drafts for USER_A'
);

-- Verify Q1, Q2, Q3
select is(
    (
        pg_temp.b5_call(
            'verify_question_drafts',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'verify_question_drafts',
                    jsonb_build_object(
                        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
                        'action_id', 'b5000000-0000-4000-8000-000000000401',
                        'expected_action_version', 1,
                        'question_ids', jsonb_build_array(
                            'b5000000-0000-4000-8000-000000000301',
                            'b5000000-0000-4000-8000-000000000302',
                            'b5000000-0000-4000-8000-000000000303'
                        ),
                        'decision', 'APPROVE'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-drafts-verify-0001',
                    'b5000000-0000-4000-8000-000000000003',
                    jsonb_build_object(
                        'approval_action_id', 'b5000000-0000-4000-8000-000000000411',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'target_type', 'PENDING_ACTION',
                        'target_id', 'b5000000-0000-4000-8000-000000000401',
                        'target_version', 1,
                        'decision', 'APPROVE',
                        'source', 'UI',
                        'source_message_id', null,
                        'created_at', '2026-11-18T08:05:00.000000Z'
                    ),
                    jsonb_build_object(
                        'action_id', 'b5000000-0000-4000-8000-000000000401',
                        'action_version', 1,
                        'target_type', 'PENDING_ACTION',
                        'target_id', 'b5000000-0000-4000-8000-000000000401',
                        'target_version', 1
                    )
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'verify Q1, Q2, Q3 through explicit decision'
);

-- Create a second draft batch (Q4) that stays DRAFT
select is(
    (
        pg_temp.b5_call(
            'create_question_drafts',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_question_drafts',
                    jsonb_build_object(
                        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'action_id', 'b5000000-0000-4000-8000-000000000402',
                        'generation_params', jsonb_build_object(
                            'topic', 'Mạng máy tính',
                            'question_type', 'MCQ',
                            'count', 1
                        ),
                        'drafts', jsonb_build_array(
                            pg_temp.b5_draft('b5000000-0000-4000-8000-000000000304', 'MCQ', 'B')
                        )
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-drafts-create-0002'
                )
            )
        ) ->> 'outcome'
    ),
    'DRAFTED',
    'create unverified DRAFT question Q4'
);

-- 3. Reject creating attempt with DRAFT question Q4
select is(
    (
        pg_temp.b5_call(
            'create_quiz_attempt',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_quiz_attempt',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000500',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'question_ids', jsonb_build_array(
                            'b5000000-0000-4000-8000-000000000301',
                            'b5000000-0000-4000-8000-000000000304'
                        ),
                        'origin', 'MANUAL',
                        'session_outcome_id', null
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-attempt-draft-reject-01'
                )
            )
        ) #>> '{error,code}'
    ),
    'STALE_ENTITY_VERSION',
    'create_quiz_attempt rejects DRAFT question with STALE_ENTITY_VERSION'
);

-- 4. Create MANUAL attempt with VERIFIED questions Q1, Q2, Q3
select is(
    (
        pg_temp.b5_call(
            'create_quiz_attempt',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_quiz_attempt',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'question_ids', jsonb_build_array(
                            'b5000000-0000-4000-8000-000000000301',
                            'b5000000-0000-4000-8000-000000000302',
                            'b5000000-0000-4000-8000-000000000303'
                        ),
                        'origin', 'MANUAL',
                        'session_outcome_id', null
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-attempt-create-0001'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'create_quiz_attempt succeeds with VERIFIED questions'
);

-- Seed a confirmed session outcome owned by user 1 (and one by user 2) for the SESSION_HANDOFF FK.
insert into app_private.user_profiles(user_id, timezone, locale, scheduling_policy)
select u, 'Asia/Ho_Chi_Minh', 'vi', app_private.default_policy()
from unnest(array['b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-000000000002']::uuid[]) u
on conflict do nothing;
insert into app_private.conversation_records(user_id, conversation_id) values
    ('b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-0000000007c1'),
    ('b5000000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-0000000007c2');
insert into app_private.learning_session(session_id, user_id, conversation_id, goal, material_ids) values
    ('b5000000-0000-4000-8000-0000000007a1', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-0000000007c1', 'goal', array[gen_random_uuid()]),
    ('b5000000-0000-4000-8000-0000000007a2', 'b5000000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-0000000007c2', 'goal', array[gen_random_uuid()]);
insert into app_private.session_outcome(outcome_id, user_id, session_id, summary, topics, duration_minutes) values
    ('b5000000-0000-4000-8000-000000000777', 'b5000000-0000-4000-8000-000000000001', 'b5000000-0000-4000-8000-0000000007a1', 's', array['t'], 5),
    ('b5000000-0000-4000-8000-000000000778', 'b5000000-0000-4000-8000-000000000002', 'b5000000-0000-4000-8000-0000000007a2', 's', array['t'], 5);

-- Create SESSION_HANDOFF attempt citing the caller's own session outcome
select is(
    (
        pg_temp.b5_call(
            'create_quiz_attempt',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_quiz_attempt',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000502',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'question_ids', jsonb_build_array('b5000000-0000-4000-8000-000000000301'),
                        'origin', 'SESSION_HANDOFF',
                        'session_outcome_id', 'b5000000-0000-4000-8000-000000000777'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-attempt-create-0002'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'create_quiz_attempt supports SESSION_HANDOFF with the caller''s session_outcome_id'
);

-- A SESSION_HANDOFF attempt cannot cite another user's outcome or a nonexistent one.
select is(
    (
        pg_temp.b5_call(
            'create_quiz_attempt',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'create_quiz_attempt',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000503',
                        'material_id', 'b5000000-0000-4000-8000-000000000101',
                        'question_ids', jsonb_build_array('b5000000-0000-4000-8000-000000000301'),
                        'origin', 'SESSION_HANDOFF',
                        'session_outcome_id', 'b5000000-0000-4000-8000-000000000778'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-attempt-create-0003'
                )
            )
        ) ->> 'outcome'
    ),
    'ERROR',
    'create_quiz_attempt rejects another user''s session_outcome_id'
);

-- 5. Cross-user access fails closed with ENTITY_NOT_FOUND
select is(
    (
        pg_temp.b5_call(
            'save_quiz_response',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'save_quiz_response',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000301',
                        'selected_option_id', 'B',
                        'validity', 'VALID'
                    ),
                    'b5000000-0000-4000-8000-000000000002',
                    'b5-cross-user-save-01'
                )
            ),
            'b5000000-0000-4000-8000-000000000002'
        ) #>> '{error,code}'
    ),
    'ENTITY_NOT_FOUND',
    'cross-user save_quiz_response fails closed with ENTITY_NOT_FOUND'
);

-- 6. Save responses for Q1 (VALID correct 'B') and Q2 (INVALID 'Z'), leaving Q3 OMITTED
select is(
    (
        pg_temp.b5_call(
            'save_quiz_response',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'save_quiz_response',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000301',
                        'selected_option_id', 'B',
                        'validity', 'VALID'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-save-resp-0001'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'save_quiz_response persists VALID response for Q1'
);

select is(
    (
        pg_temp.b5_call(
            'save_quiz_response',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'save_quiz_response',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000302',
                        'selected_option_id', 'Z',
                        'validity', 'INVALID'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-save-resp-0002'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'save_quiz_response persists INVALID response for Q2 with is_correct null'
);

-- B6: saved but unsubmitted responses are not statistical evidence.
create function pg_temp.b6_stats(p_material uuid default 'b5000000-0000-4000-8000-000000000101',
    p_user uuid default 'b5000000-0000-4000-8000-000000000001') returns jsonb
language sql as $$
    select pg_temp.b5_call('get_topic_stats',
        pg_temp.b5_request('get_topic_stats', jsonb_build_object('material_id', p_material), p_user), p_user)
$$;

select is(pg_temp.b6_stats() #>> '{data,items,0,status}', 'INSUFFICIENT_DATA',
    'B6 excludes valid saved responses before submission');
select is(pg_temp.b6_stats() #> '{data,items,0,error_rate}', 'null'::jsonb,
    'B6 does not interpret missing evidence as zero errors');
select is(pg_temp.b6_stats() #> '{data,items,0,last_attempt_at}', 'null'::jsonb,
    'B6 has no last valid attempt before submission');

-- 7. Reject submit while Q2 has INVALID saved selection ('Z'), keeping IN_PROGRESS and saved choices
create temporary table b5_submit_invalid_res as
select pg_temp.b5_call(
    'submit_quiz_attempt',
    pg_temp.b5_sign(
        pg_temp.b5_request(
            'submit_quiz_attempt',
            jsonb_build_object(
                'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                'graded_responses', jsonb_build_array(
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000601',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000301',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', 'B',
                        'validity', 'VALID',
                        'is_correct', true,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:20:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    ),
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000602',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000302',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', 'Z',
                        'validity', 'INVALID',
                        'is_correct', null,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:21:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    ),
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000603',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000303',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', null,
                        'validity', 'OMITTED',
                        'is_correct', null,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:30:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    )
                ),
                'valid_response_count', 1,
                'correct_count', 1,
                'incorrect_count', 0,
                'omitted_count', 2,
                'score_percent', 33.33,
                'submitted_at', '2026-11-18T08:30:00.000000Z'
            ),
            'b5000000-0000-4000-8000-000000000001',
            'b5-submit-attempt-0001'
        )
    )
) as response;

select is((select response ->> 'outcome' from b5_submit_invalid_res), 'ERROR', 'submit_quiz_attempt rejects INVALID saved selection');
select is((select response #>> '{error,code}' from b5_submit_invalid_res), 'INVALID_PARAMETER', 'INVALID selection returns INVALID_PARAMETER');
select is((select response #>> '{error,field}' from b5_submit_invalid_res), 'selected_option_id', 'INVALID selection reports field selected_option_id');
select ok((select (response #>> '{error,message}') like '%Câu 2%' from b5_submit_invalid_res), 'INVALID selection identifies affected question ordinal Câu 2');
select is(
    (select status from app_private.quiz_attempts where attempt_id = 'b5000000-0000-4000-8000-000000000501'),
    'IN_PROGRESS',
    'INVALID submission rejection keeps attempt IN_PROGRESS'
);
select is(
    (select selected_option_id from app_private.quiz_responses where attempt_id = 'b5000000-0000-4000-8000-000000000501' and question_id = 'b5000000-0000-4000-8000-000000000302'),
    'Z',
    'INVALID submission rejection preserves saved choices for repair or clear'
);
select is(
    (select count(*) from app_private.idempotency_records where operation = 'submit_quiz_attempt' and idempotency_key = 'b5-submit-attempt-0001'),
    0::bigint,
    'INVALID submission rejection does not consume idempotency key'
);

-- Clear Q2 to OMITTED so user can submit normally
select is(
    (
        pg_temp.b5_call(
            'save_quiz_response',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'save_quiz_response',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000302',
                        'selected_option_id', null,
                        'validity', 'OMITTED'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-save-resp-0002-clear'
                )
            )
        ) ->> 'outcome'
    ),
    'COMMITTED',
    'clearing INVALID Q2 selection to OMITTED succeeds'
);

-- Reject obsolete valid-only denominator score (100 instead of 33.33)
select is(
    (
        pg_temp.b5_call(
            'submit_quiz_attempt',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'submit_quiz_attempt',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'graded_responses', jsonb_build_array(
                            jsonb_build_object(
                                'response_id', 'b5000000-0000-4000-8000-000000000601',
                                'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                                'question_id', 'b5000000-0000-4000-8000-000000000301',
                                'user_id', 'b5000000-0000-4000-8000-000000000001',
                                'selected_option_id', 'B',
                                'validity', 'VALID',
                                'is_correct', true,
                                'graded_at', '2026-11-18T08:30:00.000000Z',
                                'created_at', '2026-11-18T08:20:00.000000Z',
                                'updated_at', '2026-11-18T08:30:00.000000Z'
                            ),
                            jsonb_build_object(
                                'response_id', 'b5000000-0000-4000-8000-000000000602',
                                'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                                'question_id', 'b5000000-0000-4000-8000-000000000302',
                                'user_id', 'b5000000-0000-4000-8000-000000000001',
                                'selected_option_id', null,
                                'validity', 'OMITTED',
                                'is_correct', null,
                                'graded_at', '2026-11-18T08:30:00.000000Z',
                                'created_at', '2026-11-18T08:21:00.000000Z',
                                'updated_at', '2026-11-18T08:30:00.000000Z'
                            ),
                            jsonb_build_object(
                                'response_id', 'b5000000-0000-4000-8000-000000000603',
                                'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                                'question_id', 'b5000000-0000-4000-8000-000000000303',
                                'user_id', 'b5000000-0000-4000-8000-000000000001',
                                'selected_option_id', null,
                                'validity', 'OMITTED',
                                'is_correct', null,
                                'graded_at', '2026-11-18T08:30:00.000000Z',
                                'created_at', '2026-11-18T08:30:00.000000Z',
                                'updated_at', '2026-11-18T08:30:00.000000Z'
                            )
                        ),
                        'valid_response_count', 1,
                        'correct_count', 1,
                        'incorrect_count', 0,
                        'omitted_count', 2,
                        'score_percent', 100,
                        'submitted_at', '2026-11-18T08:30:00.000000Z'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-submit-attempt-bad-score'
                )
            )
        ) #>> '{error,code}'
    ),
    'INVALID_PARAMETER',
    'submit_quiz_attempt rejects obsolete valid-only score_percent'
);

-- Submit and grade attempt 501 with the same idempotency key (1 VALID correct, 2 OMITTED -> score_percent=33.33)
create temporary table b5_submit_res as
select pg_temp.b5_call(
    'submit_quiz_attempt',
    pg_temp.b5_sign(
        pg_temp.b5_request(
            'submit_quiz_attempt',
            jsonb_build_object(
                'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                'graded_responses', jsonb_build_array(
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000601',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000301',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', 'B',
                        'validity', 'VALID',
                        'is_correct', true,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:20:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    ),
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000602',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000302',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', null,
                        'validity', 'OMITTED',
                        'is_correct', null,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:21:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    ),
                    jsonb_build_object(
                        'response_id', 'b5000000-0000-4000-8000-000000000603',
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000303',
                        'user_id', 'b5000000-0000-4000-8000-000000000001',
                        'selected_option_id', null,
                        'validity', 'OMITTED',
                        'is_correct', null,
                        'graded_at', '2026-11-18T08:30:00.000000Z',
                        'created_at', '2026-11-18T08:30:00.000000Z',
                        'updated_at', '2026-11-18T08:30:00.000000Z'
                    )
                ),
                'valid_response_count', 1,
                'correct_count', 1,
                'incorrect_count', 0,
                'omitted_count', 2,
                'score_percent', 33.33,
                'submitted_at', '2026-11-18T08:30:00.000000Z'
            ),
            'b5000000-0000-4000-8000-000000000001',
            'b5-submit-attempt-0001'
        )
    )
) as response;

select is((select response ->> 'outcome' from b5_submit_res), 'COMMITTED', 'submit_quiz_attempt commits graded attempt with same key after clearing INVALID');
select is((select response #>> '{data,attempt,status}' from b5_submit_res), 'SUBMITTED', 'attempt status is SUBMITTED');
select is((select (response #>> '{data,attempt,valid_response_count}')::integer from b5_submit_res), 1, 'valid_response_count excludes OMITTED');
select is((select (response #>> '{data,attempt,omitted_count}')::integer from b5_submit_res), 2, 'omitted_count matches exact omitted responses');
select is((select (response #>> '{data,attempt,score_percent}')::numeric from b5_submit_res), 33.33::numeric, 'score_percent divides by total_questions (1/3 = 33.33)');
select ok(
    not exists (
        select 1
        from app_private.quiz_responses r
        where r.attempt_id = 'b5000000-0000-4000-8000-000000000501'
          and r.validity = 'OMITTED'
          and (r.selected_option_id is not null or r.is_correct is not null)
    ),
    'OMITTED responses have selected_option_id IS NULL and is_correct IS NULL in DB'
);

-- 8. Immutability after SUBMITTED: save_quiz_response fails with STALE_ENTITY_VERSION
select is(
    (
        pg_temp.b5_call(
            'save_quiz_response',
            pg_temp.b5_sign(
                pg_temp.b5_request(
                    'save_quiz_response',
                    jsonb_build_object(
                        'attempt_id', 'b5000000-0000-4000-8000-000000000501',
                        'question_id', 'b5000000-0000-4000-8000-000000000303',
                        'selected_option_id', 'A',
                        'validity', 'VALID'
                    ),
                    'b5000000-0000-4000-8000-000000000001',
                    'b5-save-after-submit-01'
                )
            )
        ) #>> '{error,code}'
    ),
    'STALE_ENTITY_VERSION',
    'save_quiz_response on SUBMITTED attempt fails with STALE_ENTITY_VERSION'
);

-- B6: aggregate the real B5 fixture, under the authenticated caller's JWT.
select is(pg_temp.b6_stats() ->> 'outcome', 'READ', 'B6 read needs no write attestation');
select is(pg_temp.b6_stats() #>> '{data,items,0,valid_response_count}', '1',
    'B6 valid_response_count excludes OMITTED and INVALID');
select is(pg_temp.b6_stats() #>> '{data,items,0,graded_question_count}', '3',
    'B6 graded_question_count includes VALID and genuine OMITTED');
select is(pg_temp.b6_stats() #>> '{data,items,0,error_count}', '2',
    'B6 counts genuine OMITTED responses as errors while correct VALID is not');
select is((pg_temp.b6_stats() #>> '{data,items,0,error_rate}')::numeric, 0.66666666666666666667::numeric,
    'B6 error_rate divides errors by graded_question_count (2/3)');
select is(pg_temp.b6_stats() #>> '{data,items,0,last_attempt_at}', '2026-11-18T08:30:00.000000Z',
    'B6 uses submission time of the graded attempt');
select is(pg_temp.b6_stats(null) #> '{data,items}', pg_temp.b6_stats() #> '{data,items}',
    'B6 unfiltered query returns owner material topics');
select is(pg_temp.b6_stats('b5000000-0000-4000-8000-000000000101',
    'b5000000-0000-4000-8000-000000000002') #>> '{error,code}', 'ENTITY_NOT_FOUND',
    'B6 cross-user material fails closed');
select is(pg_temp.b6_stats('b5000000-0000-4000-8000-000000009999') #>> '{error,code}', 'ENTITY_NOT_FOUND',
    'B6 nonexistent material has the same error as cross-user material');
select is(pg_temp.b6_stats(null, 'b5000000-0000-4000-8000-000000000002') #> '{data,items}', '[]'::jsonb,
    'B6 unfiltered query never exposes other users');
select ok(not has_function_privilege('anon', 'app_api.get_topic_stats(jsonb)', 'execute'),
    'B6 anonymous role cannot execute statistics RPC');

-- A second submitted attempt answers Q1 incorrectly. Source links must not multiply responses.
select is(pg_temp.b5_call('create_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
    'create_quiz_attempt', jsonb_build_object(
        'attempt_id', 'b5000000-0000-4000-8000-000000000510',
        'material_id', 'b5000000-0000-4000-8000-000000000101',
        'question_ids', jsonb_build_array('b5000000-0000-4000-8000-000000000301'),
        'origin', 'MANUAL', 'session_outcome_id', null
    ), p_idem => 'b6-create-wrong-attempt'))) ->> 'outcome', 'COMMITTED', 'B6 create second attempt');
select is(pg_temp.b5_call('save_quiz_response', pg_temp.b5_sign(pg_temp.b5_request(
    'save_quiz_response', jsonb_build_object(
        'attempt_id', 'b5000000-0000-4000-8000-000000000510',
        'question_id', 'b5000000-0000-4000-8000-000000000301',
        'selected_option_id', 'A', 'validity', 'VALID'
    ), p_idem => 'b6-save-wrong-response'))) ->> 'outcome', 'COMMITTED', 'B6 save wrong valid answer');

select is(pg_temp.b5_call('submit_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
    'submit_quiz_attempt', jsonb_build_object(
        'attempt_id', 'b5000000-0000-4000-8000-000000000510',
        'graded_responses', jsonb_build_array(jsonb_build_object(
            'response_id', 'b5000000-0000-4000-8000-000000000610',
            'attempt_id', 'b5000000-0000-4000-8000-000000000510',
            'question_id', 'b5000000-0000-4000-8000-000000000301',
            'user_id', 'b5000000-0000-4000-8000-000000000001',
            'selected_option_id', 'A', 'validity', 'VALID', 'is_correct', false,
            'graded_at', '2026-11-18T08:40:00.000000Z',
            'created_at', '2026-11-18T08:35:00.000000Z',
            'updated_at', '2026-11-18T08:40:00.000000Z'
        )),
        'valid_response_count', 1, 'correct_count', 0, 'incorrect_count', 1,
        'omitted_count', 0, 'score_percent', 0, 'submitted_at', '2026-11-18T08:40:00.000000Z'
    ), p_idem => 'b6-submit-wrong-attempt'))) ->> 'outcome', 'COMMITTED', 'B6 submit wrong valid answer');
select is(pg_temp.b6_stats() #>> '{data,items,0,valid_response_count}', '2', 'B6 valid_response_count counts VALID responses across submitted attempts');
select is(pg_temp.b6_stats() #>> '{data,items,0,graded_question_count}', '4', 'B6 graded_question_count sums VALID and genuine OMITTED across submitted attempts');
select is(pg_temp.b6_stats() #>> '{data,items,0,error_count}', '3', 'B6 counts valid incorrect and genuine OMITTED answers as errors');
select is((pg_temp.b6_stats() #>> '{data,items,0,error_rate}')::numeric, 0.75::numeric, 'B6 error rate is errors divided by graded_question_count (3/4)');
select is(pg_temp.b6_stats() #>> '{data,items,0,last_attempt_at}', '2026-11-18T08:40:00.000000Z', 'B6 latest graded submission wins');

-- Submit all-OMITTED (scores 0, counts as genuine omitted error and graded sample) and verify all-INVALID is rejected at submit.
create function pg_temp.b6_submit_excluded(p_attempt uuid, p_selected text, p_score numeric default 0) returns jsonb
language plpgsql as $$
declare
    v_result jsonb;
    v_validity text := case when p_selected is null then 'OMITTED' else 'INVALID' end;
    v_time text := '2026-11-18T08:50:00.000000Z';
begin
    v_result := pg_temp.b5_call('create_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
        'create_quiz_attempt', jsonb_build_object(
            'attempt_id', p_attempt, 'material_id', 'b5000000-0000-4000-8000-000000000101',
            'question_ids', jsonb_build_array('b5000000-0000-4000-8000-000000000301'),
            'origin', 'MANUAL', 'session_outcome_id', null), p_idem => 'b6-create-' || p_attempt)));
    if v_result ->> 'outcome' <> 'COMMITTED' then return v_result; end if;
    v_result := pg_temp.b5_call('save_quiz_response', pg_temp.b5_sign(pg_temp.b5_request(
        'save_quiz_response', jsonb_build_object(
            'attempt_id', p_attempt, 'question_id', 'b5000000-0000-4000-8000-000000000301',
            'selected_option_id', p_selected, 'validity', v_validity), p_idem => 'b6-save-' || p_attempt)));
    if v_result ->> 'outcome' <> 'COMMITTED' then return v_result; end if;
    return pg_temp.b5_call('submit_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
        'submit_quiz_attempt', jsonb_build_object(
            'attempt_id', p_attempt,
            'graded_responses', jsonb_build_array(jsonb_build_object(
                'response_id', p_attempt, 'attempt_id', p_attempt,
                'question_id', 'b5000000-0000-4000-8000-000000000301',
                'user_id', 'b5000000-0000-4000-8000-000000000001',
                'selected_option_id', p_selected, 'validity', v_validity, 'is_correct', null,
                'graded_at', v_time, 'created_at', v_time, 'updated_at', v_time)),
            'valid_response_count', 0, 'correct_count', 0, 'incorrect_count', 0,
            'omitted_count', 1, 'score_percent', p_score, 'submitted_at', v_time
        ), p_idem => 'b6-submit-' || p_attempt)));
end $$;
create temporary table b6_omit_res as
select pg_temp.b6_submit_excluded('b5000000-0000-4000-8000-000000000520', null, 0) as response;
select is((select response ->> 'outcome' from b6_omit_res), 'COMMITTED', 'B6 submit all-omitted attempt with score 0');
select is((select (response #>> '{data,attempt,score_percent}')::numeric from b6_omit_res), 0::numeric, 'all-omitted attempt scores 0');
select is(
    pg_temp.b6_submit_excluded('b5000000-0000-4000-8000-000000000522', null, null) #>> '{error,code}',
    'INVALID_PARAMETER',
    'all-omitted attempt rejects legacy null score_percent on new submit'
);
create temporary table b6_inv_res as
select pg_temp.b6_submit_excluded('b5000000-0000-4000-8000-000000000521', 'Z', 0) as response;
select is((select response #>> '{error,code}' from b6_inv_res), 'INVALID_PARAMETER', 'all-invalid attempt is rejected at submission');
select is((select response #>> '{error,field}' from b6_inv_res), 'selected_option_id', 'all-invalid rejection reports selected_option_id');
select ok((select (response #>> '{error,message}') like '%Câu 1%' from b6_inv_res), 'all-invalid rejection identifies Câu 1');
select is(
    (select status from app_private.quiz_attempts where attempt_id = 'b5000000-0000-4000-8000-000000000521'),
    'IN_PROGRESS',
    'rejected all-invalid attempt stays IN_PROGRESS'
);
select is(pg_temp.b6_stats() #>> '{data,items,0,valid_response_count}', '2', 'B6 all-omitted and rejected all-invalid submissions do not increase valid_response_count');
select is(pg_temp.b6_stats() #>> '{data,items,0,graded_question_count}', '5', 'B6 genuine all-omitted submission increases graded_question_count while rejected all-invalid does not');
select is(pg_temp.b6_stats() #>> '{data,items,0,error_count}', '4', 'B6 genuine all-omitted submission counts as an error while rejected all-invalid does not');
select is(pg_temp.b6_stats() #>> '{data,items,0,last_attempt_at}', '2026-11-18T08:50:00.000000Z', 'B6 genuine all-omitted submission advances last_attempt_at while rejected all-invalid does not');

-- Same topic in another material remains separate and explicitly has insufficient data.
select is(pg_temp.b5_call('store_assessment_material', pg_temp.b5_sign(pg_temp.b5_request(
    'store_assessment_material', jsonb_build_object(
        'material_id', 'b5000000-0000-4000-8000-000000000102',
        'conversation_id', 'b5000000-0000-4000-8000-000000000003',
        'filename', 'mang-2.md', 'mime_type', 'text/markdown', 'size_bytes', 3,
        'sha256', repeat('b', 64), 'page_count', 1, 'char_count', 3,
        'topics', jsonb_build_array('Mạng máy tính'), 'chunks', jsonb_build_array(jsonb_build_object(
            'chunk_id', 'b5000000-0000-4000-8000-000000000202',
            'material_id', 'b5000000-0000-4000-8000-000000000102',
            'user_id', 'b5000000-0000-4000-8000-000000000001',
            'page', 1, 'topic', 'Mạng máy tính', 'chunk_index', 0, 'text', 'TCP',
            'created_at', '2026-11-18T08:00:00.000000Z'))
    ), p_idem => 'b6-store-second-material'))) ->> 'outcome', 'COMMITTED', 'B6 store same topic in second material');
select is(jsonb_array_length(pg_temp.b6_stats(null) #> '{data,items}'), 2, 'B6 does not merge same topic across materials');
select is(pg_temp.b6_stats('b5000000-0000-4000-8000-000000000102') #>> '{data,items,0,status}',
    'INSUFFICIENT_DATA', 'B6 never borrows evidence from another material');

-- 9. Isolated real RPC mixed 10-question attempt (1/10=10%, 5 wrong, 4 omitted), no-omitted control,
-- and historic zero-valid null shape check.
create function pg_temp.b5_draft_mat(
    p_qid uuid,
    p_conv uuid,
    p_mat uuid,
    p_chunk uuid,
    p_answer text default 'B'
) returns jsonb
language sql as $$
    select jsonb_build_object(
        'assessment_version', '1.0.0',
        'question_id', p_qid,
        'user_id', 'b5000000-0000-4000-8000-000000000001',
        'conversation_id', p_conv,
        'material_id', p_mat,
        'version', 1,
        'topic', 'Hệ điều hành',
        'question_type', 'MCQ',
        'stem', 'Câu hỏi kiểm tra ' || p_qid::text || '?',
        'options', jsonb_build_array(
            jsonb_build_object('option_id', 'A', 'text', 'Lựa chọn A'),
            jsonb_build_object('option_id', 'B', 'text', 'Lựa chọn B'),
            jsonb_build_object('option_id', 'C', 'text', 'Lựa chọn C'),
            jsonb_build_object('option_id', 'D', 'text', 'Lựa chọn D')
        ),
        'answer_key', p_answer,
        'explanation', 'Giải thích chuẩn.',
        'source_chunk_ids', jsonb_build_array(p_chunk),
        'status', 'DRAFT',
        'model', 'deepseek-chat',
        'prompt_version', 'f2-question-v1',
        'verified_at', null,
        'created_at', '2026-11-18T08:01:00.000000Z',
        'updated_at', '2026-11-18T08:01:00.000000Z'
    )
$$;

select is(
    pg_temp.b5_call('store_assessment_material', pg_temp.b5_sign(pg_temp.b5_request(
        'store_assessment_material', jsonb_build_object(
            'material_id', 'b5000000-0000-4000-8000-000000000103',
            'conversation_id', 'b5000000-0000-4000-8000-000000000009',
            'filename', 'os-mix10.md', 'mime_type', 'text/markdown',
            'size_bytes', octet_length('Tiến trình và luồng trong hệ điều hành.'),
            'sha256', repeat('d', 64), 'page_count', 1,
            'char_count', length('Tiến trình và luồng trong hệ điều hành.'),
            'topics', jsonb_build_array('Hệ điều hành'), 'chunks', jsonb_build_array(jsonb_build_object(
                'chunk_id', 'b5000000-0000-4000-8000-000000000203',
                'material_id', 'b5000000-0000-4000-8000-000000000103',
                'user_id', 'b5000000-0000-4000-8000-000000000001',
                'page', 1, 'topic', 'Hệ điều hành', 'chunk_index', 0, 'text', 'Tiến trình và luồng trong hệ điều hành.',
                'created_at', '2026-11-18T08:00:00.000000Z'))
        ), p_idem => 'b5-mix10-store-mat', p_conv => 'b5000000-0000-4000-8000-000000000009'))) ->> 'outcome',
    'COMMITTED',
    'store isolated material for mixed-10 RPC scoring test'
);

select is(
    pg_temp.b5_call('create_question_drafts', pg_temp.b5_sign(pg_temp.b5_request(
        'create_question_drafts', jsonb_build_object(
            'conversation_id', 'b5000000-0000-4000-8000-000000000009',
            'material_id', 'b5000000-0000-4000-8000-000000000103',
            'action_id', 'b5000000-0000-4000-8000-000000000409',
            'generation_params', jsonb_build_object('topic', 'Hệ điều hành', 'question_type', 'MCQ', 'count', 10),
            'drafts', (
                select jsonb_agg(
                    pg_temp.b5_draft_mat(
                        ('b5000000-0000-4000-8000-0000000003' || lpad(i::text, 2, '0'))::uuid,
                        'b5000000-0000-4000-8000-000000000009',
                        'b5000000-0000-4000-8000-000000000103',
                        'b5000000-0000-4000-8000-000000000203',
                        'B'
                    ) order by i
                )
                from generate_series(11, 20) as i
            )
        ), p_idem => 'b5-mix10-create-drafts', p_conv => 'b5000000-0000-4000-8000-000000000009'))) ->> 'outcome',
    'DRAFTED',
    'create 10 drafts for isolated mixed-10 RPC test'
);

select is(
    pg_temp.b5_call('verify_question_drafts', pg_temp.b5_sign(pg_temp.b5_request(
        'verify_question_drafts', jsonb_build_object(
            'conversation_id', 'b5000000-0000-4000-8000-000000000009',
            'action_id', 'b5000000-0000-4000-8000-000000000409',
            'expected_action_version', 1,
            'question_ids', (
                select jsonb_agg(('b5000000-0000-4000-8000-0000000003' || lpad(i::text, 2, '0')) order by i)
                from generate_series(11, 20) as i
            ),
            'decision', 'APPROVE'
        ),
        'b5000000-0000-4000-8000-000000000001',
        'b5-mix10-verify-drafts',
        'b5000000-0000-4000-8000-000000000009',
        jsonb_build_object(
            'approval_action_id', 'b5000000-0000-4000-8000-000000000419',
            'user_id', 'b5000000-0000-4000-8000-000000000001',
            'target_type', 'PENDING_ACTION',
            'target_id', 'b5000000-0000-4000-8000-000000000409',
            'target_version', 1,
            'decision', 'APPROVE',
            'source', 'UI',
            'source_message_id', null,
            'created_at', '2026-11-18T08:05:00.000000Z'
        ),
        jsonb_build_object(
            'action_id', 'b5000000-0000-4000-8000-000000000409',
            'action_version', 1,
            'target_type', 'PENDING_ACTION',
            'target_id', 'b5000000-0000-4000-8000-000000000409',
            'target_version', 1
        )
    ))) ->> 'outcome',
    'COMMITTED',
    'verify all 10 questions for mixed-10 RPC test'
);

select is(
    pg_temp.b5_call('create_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
        'create_quiz_attempt', jsonb_build_object(
            'attempt_id', 'b5000000-0000-4000-8000-000000000530',
            'material_id', 'b5000000-0000-4000-8000-000000000103',
            'question_ids', (
                select jsonb_agg(('b5000000-0000-4000-8000-0000000003' || lpad(i::text, 2, '0')) order by i)
                from generate_series(11, 20) as i
            ),
            'origin', 'MANUAL', 'session_outcome_id', null
        ), p_idem => 'b5-mix10-create-att'))) ->> 'outcome',
    'COMMITTED',
    'create mixed-10 quiz attempt'
);

-- Save ordinal 1 = B (correct), ordinals 2..6 = A (5 wrong), ordinal 7 = null (saved OMITTED), ordinals 8..10 unsaved
select ok(
    (
        select bool_and(
            pg_temp.b5_call('save_quiz_response', pg_temp.b5_sign(pg_temp.b5_request(
                'save_quiz_response', jsonb_build_object(
                    'attempt_id', 'b5000000-0000-4000-8000-000000000530',
                    'question_id', ('b5000000-0000-4000-8000-0000000003' || lpad(q.num::text, 2, '0')),
                    'selected_option_id', q.opt,
                    'validity', case when q.opt is null then 'OMITTED' else 'VALID' end
                ), p_idem => 'b5-mix10-save-' || q.num::text))) ->> 'outcome' = 'COMMITTED'
        )
        from (values (11, 'B'), (12, 'A'), (13, 'A'), (14, 'A'), (15, 'A'), (16, 'A'), (17, null)) as q(num, opt)
    ),
    'save 1 correct, 5 wrong, 1 explicit omitted for mixed-10 attempt'
);

create temporary table b5_mix10_submit as
select pg_temp.b5_call('submit_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
    'submit_quiz_attempt', jsonb_build_object(
        'attempt_id', 'b5000000-0000-4000-8000-000000000530',
        'graded_responses', (
            select jsonb_agg(
                jsonb_build_object(
                    'response_id', ('b5000000-0000-4000-8000-0000000006' || lpad(i::text, 2, '0')),
                    'attempt_id', 'b5000000-0000-4000-8000-000000000530',
                    'question_id', ('b5000000-0000-4000-8000-0000000003' || lpad(i::text, 2, '0')),
                    'user_id', 'b5000000-0000-4000-8000-000000000001',
                    'selected_option_id', case when i = 11 then 'B' when i between 12 and 16 then 'A' else null end,
                    'validity', case when i between 11 and 16 then 'VALID' else 'OMITTED' end,
                    'is_correct', case when i = 11 then true when i between 12 and 16 then false else null end,
                    'graded_at', '2026-11-18T08:52:00.000000Z',
                    'created_at', '2026-11-18T08:51:00.000000Z',
                    'updated_at', '2026-11-18T08:52:00.000000Z'
                ) order by i
            )
            from generate_series(11, 20) as i
        ),
        'valid_response_count', 6,
        'correct_count', 1,
        'incorrect_count', 5,
        'omitted_count', 4,
        'score_percent', 10,
        'submitted_at', '2026-11-18T08:52:00.000000Z'
    ), p_idem => 'b5-mix10-submit-0001'))) as response;

select is((select response ->> 'outcome' from b5_mix10_submit), 'COMMITTED', 'mixed-10 RPC submit commits');
select is((select (response #>> '{data,attempt,total_questions}')::integer from b5_mix10_submit), 10, 'mixed-10 total_questions is 10');
select is((select (response #>> '{data,attempt,valid_response_count}')::integer from b5_mix10_submit), 6, 'mixed-10 valid_response_count is 6');
select is((select (response #>> '{data,attempt,correct_count}')::integer from b5_mix10_submit), 1, 'mixed-10 correct_count is 1');
select is((select (response #>> '{data,attempt,incorrect_count}')::integer from b5_mix10_submit), 5, 'mixed-10 incorrect_count is 5');
select is((select (response #>> '{data,attempt,omitted_count}')::integer from b5_mix10_submit), 4, 'mixed-10 omitted_count is 4');
select is((select (response #>> '{data,attempt,score_percent}')::numeric from b5_mix10_submit), 10::numeric, 'mixed-10 score_percent is 10 (1/10)');
select is(
    (
        select count(*)
        from jsonb_array_elements((select response #> '{data,responses}' from b5_mix10_submit)) with ordinality as r(elem, ord)
        where r.ord between 7 and 10
          and r.elem ->> 'validity' = 'OMITTED'
          and r.elem -> 'selected_option_id' = 'null'::jsonb
          and r.elem -> 'is_correct' = 'null'::jsonb
    ),
    4::bigint,
    'mixed-10 ordinals 7..10 are OMITTED with null selected_option_id and null is_correct'
);

-- No-omitted control (3 correct, 1 wrong, 0 omitted -> 75%)
select is(
    pg_temp.b5_call('create_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
        'create_quiz_attempt', jsonb_build_object(
            'attempt_id', 'b5000000-0000-4000-8000-000000000531',
            'material_id', 'b5000000-0000-4000-8000-000000000103',
            'question_ids', jsonb_build_array(
                'b5000000-0000-4000-8000-000000000311',
                'b5000000-0000-4000-8000-000000000312',
                'b5000000-0000-4000-8000-000000000313',
                'b5000000-0000-4000-8000-000000000314'
            ),
            'origin', 'MANUAL', 'session_outcome_id', null
        ), p_idem => 'b5-noomit-create-att'))) ->> 'outcome',
    'COMMITTED',
    'create no-omitted control quiz attempt'
);
select ok(
    (
        select bool_and(
            pg_temp.b5_call('save_quiz_response', pg_temp.b5_sign(pg_temp.b5_request(
                'save_quiz_response', jsonb_build_object(
                    'attempt_id', 'b5000000-0000-4000-8000-000000000531',
                    'question_id', ('b5000000-0000-4000-8000-0000000003' || lpad(q.num::text, 2, '0')),
                    'selected_option_id', q.opt,
                    'validity', 'VALID'
                ), p_idem => 'b5-noomit-save-' || q.num::text))) ->> 'outcome' = 'COMMITTED'
        )
        from (values (11, 'B'), (12, 'B'), (13, 'B'), (14, 'A')) as q(num, opt)
    ),
    'save all 4 valid answers for no-omitted control attempt'
);
create temporary table b5_noomit_submit as
select pg_temp.b5_call('submit_quiz_attempt', pg_temp.b5_sign(pg_temp.b5_request(
    'submit_quiz_attempt', jsonb_build_object(
        'attempt_id', 'b5000000-0000-4000-8000-000000000531',
        'graded_responses', (
            select jsonb_agg(
                jsonb_build_object(
                    'response_id', ('b5000000-0000-4000-8000-0000000007' || lpad(i::text, 2, '0')),
                    'attempt_id', 'b5000000-0000-4000-8000-000000000531',
                    'question_id', ('b5000000-0000-4000-8000-0000000003' || lpad(i::text, 2, '0')),
                    'user_id', 'b5000000-0000-4000-8000-000000000001',
                    'selected_option_id', case when i <= 13 then 'B' else 'A' end,
                    'validity', 'VALID',
                    'is_correct', (i <= 13),
                    'graded_at', '2026-11-18T08:53:00.000000Z',
                    'created_at', '2026-11-18T08:52:30.000000Z',
                    'updated_at', '2026-11-18T08:53:00.000000Z'
                ) order by i
            )
            from generate_series(11, 14) as i
        ),
        'valid_response_count', 4,
        'correct_count', 3,
        'incorrect_count', 1,
        'omitted_count', 0,
        'score_percent', 75,
        'submitted_at', '2026-11-18T08:53:00.000000Z'
    ), p_idem => 'b5-noomit-submit-0001'))) as response;
select is((select response ->> 'outcome' from b5_noomit_submit), 'COMMITTED', 'no-omitted control submit commits');
select is((select (response #>> '{data,attempt,omitted_count}')::integer from b5_noomit_submit), 0, 'no-omitted control omitted_count is 0');
select is((select (response #>> '{data,attempt,score_percent}')::numeric from b5_noomit_submit), 75::numeric, 'no-omitted control score_percent is 75');

-- Historic SUBMITTED zero-valid row with NULL score_percent remains permitted by check constraint; non-zero is rejected
select lives_ok(
    $$insert into app_private.quiz_attempts (
        attempt_id, user_id, material_id, origin, session_outcome_id, status,
        question_ids, total_questions, valid_response_count, correct_count,
        incorrect_count, omitted_count, score_percent, started_at, submitted_at
    ) values (
        'b5000000-0000-4000-8000-000000000532',
        'b5000000-0000-4000-8000-000000000001',
        'b5000000-0000-4000-8000-000000000103',
        'MANUAL', null, 'SUBMITTED',
        '["b5000000-0000-4000-8000-000000000311"]'::jsonb,
        1, 0, 0, 0, 1, null, '2026-11-18T08:50:00.000000Z', '2026-11-18T08:55:00.000000Z'
    )$$,
    'quiz_attempts_status_shape_check still permits historic SUBMITTED zero-valid row with NULL score_percent'
);
select throws_ok(
    $$insert into app_private.quiz_attempts (
        attempt_id, user_id, material_id, origin, session_outcome_id, status,
        question_ids, total_questions, valid_response_count, correct_count,
        incorrect_count, omitted_count, score_percent, started_at, submitted_at
    ) values (
        'b5000000-0000-4000-8000-000000000533',
        'b5000000-0000-4000-8000-000000000001',
        'b5000000-0000-4000-8000-000000000103',
        'MANUAL', null, 'SUBMITTED',
        '["b5000000-0000-4000-8000-000000000311"]'::jsonb,
        1, 0, 0, 0, 1, 10, '2026-11-18T08:50:00.000000Z', '2026-11-18T08:55:00.000000Z'
    )$$,
    '23514',
    null,
    'quiz_attempts_status_shape_check rejects SUBMITTED zero-valid row with non-zero score_percent'
);

select * from finish();
rollback;
