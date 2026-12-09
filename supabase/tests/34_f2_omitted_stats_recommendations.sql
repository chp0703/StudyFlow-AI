-- F2 topic stats and revision recommendation evidence with genuine omitted responses,
-- different-topic isolation, legacy INVALID exclusion, and historical evidence roundtrip.
begin;
select no_plan();
set local search_path = public, extensions;

create function pg_temp.f2_call(
    op text, args jsonb, conv uuid, ikey text default 'f2-omit-key-000001',
    uid uuid default 'e3400000-0000-4000-8000-000000000001',
    approval jsonb default null, aref jsonb default null,
    msg_id uuid default 'e3400000-0000-4000-8000-000000000004'
) returns jsonb language plpgsql as $$
declare
    res jsonb; stamp timestamptz := clock_timestamp(); body jsonb; payload text;
    req jsonb := jsonb_build_object(
        'contract_version', '1.0.1', 'schema_version', '1.1', 'request_id', 'f2-omit-req',
        'operation', op, 'arguments', args, 'attestation', null,
        'execution_context', jsonb_build_object(
            'conversation_id', conv,
            'idempotency_key', case when app_private.rpc_is_read(op) then null else ikey end,
            'approval_action', approval, 'action_reference', aref,
            'trusted_context', jsonb_build_object(
                'request_id', 'f2-omit-req', 'message_id', msg_id,
                'principal', jsonb_build_object('user_id', uid),
                'timezone', 'Asia/Ho_Chi_Minh', 'locale', 'vi-VN', 'received_at', app_private.iso(stamp))));
begin
    if not app_private.rpc_is_read(op) then
        body := jsonb_build_object(
            'v', 1, 'key_id', 'f2-omit-key', 'user_id', uid, 'rpc', op, 'request_id', 'f2-omit-req',
            'request_digest', encode(extensions.digest(convert_to(app_private.canonical_json(req - 'attestation'), 'UTF8'), 'sha256'), 'hex'),
            'issued_at', app_private.iso(stamp), 'expires_at', app_private.iso(stamp + interval '60 seconds'));
        payload := rtrim(translate(replace(encode(convert_to(app_private.canonical_json(body), 'UTF8'), 'base64'), E'\n', ''), '+/', '-_'), '=');
        req := jsonb_set(req, '{attestation}', jsonb_build_object(
            'key_id', 'f2-omit-key', 'payload', payload,
            'signature', encode(extensions.hmac(convert_to(payload, 'UTF8'), decode(repeat('55', 32), 'hex'), 'sha256'), 'hex')));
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

create function pg_temp.submit_zero_valid_attempt(p_attempt_id uuid, p_total integer, p_submitted_at timestamptz)
returns void language plpgsql as $$
begin
    update app_private.quiz_attempts
       set status = 'SUBMITTED', valid_response_count = 0, correct_count = 0, incorrect_count = 0,
           omitted_count = p_total, score_percent = 0, submitted_at = p_submitted_at
     where attempt_id = p_attempt_id;
exception when check_violation then
    update app_private.quiz_attempts
       set status = 'SUBMITTED', valid_response_count = 0, correct_count = 0, incorrect_count = 0,
           omitted_count = p_total, score_percent = null, submitted_at = p_submitted_at
     where attempt_id = p_attempt_id;
end $$;

insert into auth.users(id) values
    ('e3400000-0000-4000-8000-000000000001'),
    ('e3400000-0000-4000-8000-000000000002');
insert into app_private.rpc_attestation_keys(key_id, key_material, not_before, not_after)
values ('f2-omit-key', decode(repeat('55', 32), 'hex'), clock_timestamp() - interval '1 hour', clock_timestamp() + interval '1 hour');

-- Seed two materials for owner A:
-- mat1 (10 TCP + 2 UDP questions, mixed 1 right / 5 wrong / 4 omitted + legacy INVALID attempt)
-- mat2 (10 TCP + 1 UDP questions, all omitted 10/10)
do $$
declare
    v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
    v_conv1 uuid := 'e3400000-0000-4000-8000-000000000003';
    v_conv2 uuid := 'e3400000-0000-4000-8000-000000000005';
    v_conv3 uuid := 'e3400000-0000-4000-8000-000000000006';
    v_mat1 uuid := 'e3400000-0000-4000-8000-000000000010';
    v_mat2 uuid := 'e3400000-0000-4000-8000-000000000011';
    v_chunks1 jsonb := '[]'::jsonb;
    v_chunks2 jsonb := '[]'::jsonb;
    v_chars1 integer := 0;
    v_chars2 integer := 0;
    v_chunk_text text;
    v_qids1 jsonb := '[]'::jsonb;
    v_qids2 jsonb := '[]'::jsonb;
    v_res jsonb;
    v_qid uuid;
    v_cid uuid;
    i integer;
begin
    for i in 0..11 loop
        v_cid := ('e3400000-0000-4000-8000-0000000001' || lpad(i::text, 2, '0'))::uuid;
        v_chunk_text := 'TCP chunk ' || i::text;
        v_chars1 := v_chars1 + length(v_chunk_text);
        v_chunks1 := v_chunks1 || jsonb_build_array(jsonb_build_object(
            'chunk_id', v_cid, 'material_id', v_mat1, 'user_id', v_uid,
            'page', 1, 'topic', 'TCP', 'chunk_index', i,
            'text', v_chunk_text, 'created_at', '2026-12-09T08:00:00Z'
        ));
    end loop;

    v_res := pg_temp.f2_call('store_assessment_material', jsonb_build_object(
        'conversation_id', v_conv1, 'material_id', v_mat1,
        'filename', 'tcp_mixed.md', 'mime_type', 'text/markdown', 'size_bytes', 400,
        'sha256', repeat('a', 64), 'page_count', 1, 'char_count', v_chars1,
        'topics', jsonb_build_array('TCP'), 'chunks', v_chunks1
    ), v_conv1, 'f2-omit-mat1-key-001');
    if v_res ->> 'outcome' <> 'COMMITTED' then
        raise exception 'store mat1 failed: %', v_res;
    end if;

    for i in 0..10 loop
        v_cid := ('e3400000-0000-4000-8000-0000000002' || lpad(i::text, 2, '0'))::uuid;
        v_chunk_text := 'TCP omitted chunk ' || i::text;
        v_chars2 := v_chars2 + length(v_chunk_text);
        v_chunks2 := v_chunks2 || jsonb_build_array(jsonb_build_object(
            'chunk_id', v_cid, 'material_id', v_mat2, 'user_id', v_uid,
            'page', 1, 'topic', 'TCP', 'chunk_index', i,
            'text', v_chunk_text, 'created_at', '2026-12-09T08:00:00Z'
        ));
    end loop;

    v_res := pg_temp.f2_call('store_assessment_material', jsonb_build_object(
        'conversation_id', v_conv2, 'material_id', v_mat2,
        'filename', 'tcp_all_omitted.md', 'mime_type', 'text/markdown', 'size_bytes', 400,
        'sha256', repeat('b', 64), 'page_count', 1, 'char_count', v_chars2,
        'topics', jsonb_build_array('TCP'), 'chunks', v_chunks2
    ), v_conv2, 'f2-omit-mat2-key-001');
    if v_res ->> 'outcome' <> 'COMMITTED' then
        raise exception 'store mat2 failed: %', v_res;
    end if;

    -- Ensure conversation 3 exists for legacy recommendation roundtrip
    insert into app_private.conversation_records(conversation_id, user_id) values (v_conv3, v_uid);
    insert into app_private.source_messages(message_id, user_id, conversation_id, source, role, text, received_at)
    values
        ('e3400000-0000-4000-8000-000000000004', v_uid, v_conv1, 'UI', 'USER', 'Recommend TCP', '2026-12-09T08:05:00Z'),
        ('e3400000-0000-4000-8000-000000000007', v_uid, v_conv2, 'UI', 'USER', 'Recommend TCP all omitted', '2026-12-09T08:06:00Z'),
        ('e3400000-0000-4000-8000-000000000008', v_uid, v_conv3, 'UI', 'USER', 'Legacy recommendation', '2026-12-09T08:07:00Z');

    -- 10 TCP + 2 UDP verified questions on mat1
    for i in 0..11 loop
        v_qid := ('e3400000-0000-4000-8000-0000000011' || lpad(i::text, 2, '0'))::uuid;
        v_cid := ('e3400000-0000-4000-8000-0000000001' || lpad(i::text, 2, '0'))::uuid;
        v_qids1 := v_qids1 || jsonb_build_array(v_qid::text);
        insert into app_private.question_drafts(
            question_id, user_id, conversation_id, material_id, topic, question_type,
            stem, options, answer_key, source_chunk_ids, prompt_version
        ) values (
            v_qid, v_uid, v_conv1, v_mat1, case when i < 10 then 'TCP' else 'UDP' end, 'MCQ',
            'Q' || i::text || '?',
            jsonb_build_array(jsonb_build_object('option_id', 'A', 'text', 'Right'), jsonb_build_object('option_id', 'B', 'text', 'Wrong')),
            'A', jsonb_build_array(v_cid::text), 'f2-omit-test'
        );
        insert into app_private.question_draft_sources(question_id, chunk_id, user_id, material_id, source_order)
        values (v_qid, v_cid, v_uid, v_mat1, 0);
        update app_private.question_drafts set status = 'VERIFIED', version = 2, verified_at = '2026-12-09T08:01:00Z'
        where question_id = v_qid;
    end loop;

    -- Attempt 1 on mat1: 1 right (i=0), 5 wrong (i=1..5), 4 omitted (i=6..9) on TCP + 2 omitted on UDP (i=10..11)
    insert into app_private.quiz_attempts(attempt_id, user_id, material_id, origin, question_ids, total_questions, omitted_count)
    values ('e3400000-0000-4000-8000-000000002001', v_uid, v_mat1, 'MANUAL', v_qids1, 12, 12);
    for i in 0..11 loop
        v_qid := ('e3400000-0000-4000-8000-0000000011' || lpad(i::text, 2, '0'))::uuid;
        if i = 0 then
            insert into app_private.quiz_responses(response_id, user_id, attempt_id, question_id, selected_option_id, validity, is_correct, graded_at)
            values (('e3400000-0000-4000-8000-0000000031' || lpad(i::text, 2, '0'))::uuid, v_uid, 'e3400000-0000-4000-8000-000000002001', v_qid, 'A', 'VALID', true, '2026-12-09T08:10:00Z');
        elsif i between 1 and 5 then
            insert into app_private.quiz_responses(response_id, user_id, attempt_id, question_id, selected_option_id, validity, is_correct, graded_at)
            values (('e3400000-0000-4000-8000-0000000031' || lpad(i::text, 2, '0'))::uuid, v_uid, 'e3400000-0000-4000-8000-000000002001', v_qid, 'B', 'VALID', false, '2026-12-09T08:10:00Z');
        else
            insert into app_private.quiz_responses(response_id, user_id, attempt_id, question_id, selected_option_id, validity, is_correct, graded_at)
            values (('e3400000-0000-4000-8000-0000000031' || lpad(i::text, 2, '0'))::uuid, v_uid, 'e3400000-0000-4000-8000-000000002001', v_qid, null, 'OMITTED', null, '2026-12-09T08:10:00Z');
        end if;
    end loop;
    update app_private.quiz_attempts
       set status = 'SUBMITTED', valid_response_count = 6, correct_count = 1, incorrect_count = 5,
           omitted_count = 6, score_percent = 16.67, submitted_at = '2026-12-09T08:10:00Z'
     where attempt_id = 'e3400000-0000-4000-8000-000000002001';

    -- Attempt 2 on mat1: legacy INVALID responses (must be excluded from stats and recommendation)
    insert into app_private.quiz_attempts(attempt_id, user_id, material_id, origin, question_ids, total_questions, omitted_count)
    values ('e3400000-0000-4000-8000-000000002002', v_uid, v_mat1, 'MANUAL', jsonb_build_array('e3400000-0000-4000-8000-000000001100'), 1, 1);
    insert into app_private.quiz_responses(response_id, user_id, attempt_id, question_id, selected_option_id, validity, is_correct, graded_at)
    values ('e3400000-0000-4000-8000-000000003200', v_uid, 'e3400000-0000-4000-8000-000000002002', 'e3400000-0000-4000-8000-000000001100', 'Z', 'INVALID', null, '2026-12-09T08:12:00Z');
    perform pg_temp.submit_zero_valid_attempt('e3400000-0000-4000-8000-000000002002', 1, '2026-12-09T08:12:00Z');

    -- 10 TCP + 1 UDP verified questions on mat2 (all omitted)
    for i in 0..10 loop
        v_qid := ('e3400000-0000-4000-8000-0000000012' || lpad(i::text, 2, '0'))::uuid;
        v_cid := ('e3400000-0000-4000-8000-0000000002' || lpad(i::text, 2, '0'))::uuid;
        v_qids2 := v_qids2 || jsonb_build_array(v_qid::text);
        insert into app_private.question_drafts(
            question_id, user_id, conversation_id, material_id, topic, question_type,
            stem, options, answer_key, source_chunk_ids, prompt_version
        ) values (
            v_qid, v_uid, v_conv2, v_mat2, case when i < 10 then 'TCP' else 'UDP' end, 'MCQ',
            'Omit Q' || i::text || '?',
            jsonb_build_array(jsonb_build_object('option_id', 'A', 'text', 'Right'), jsonb_build_object('option_id', 'B', 'text', 'Wrong')),
            'A', jsonb_build_array(v_cid::text), 'f2-omit-test'
        );
        insert into app_private.question_draft_sources(question_id, chunk_id, user_id, material_id, source_order)
        values (v_qid, v_cid, v_uid, v_mat2, 0);
        update app_private.question_drafts set status = 'VERIFIED', version = 2, verified_at = '2026-12-09T08:02:00Z'
        where question_id = v_qid;
    end loop;

    insert into app_private.quiz_attempts(attempt_id, user_id, material_id, origin, question_ids, total_questions, omitted_count)
    values ('e3400000-0000-4000-8000-000000002003', v_uid, v_mat2, 'MANUAL', v_qids2, 11, 11);
    for i in 0..10 loop
        v_qid := ('e3400000-0000-4000-8000-0000000012' || lpad(i::text, 2, '0'))::uuid;
        insert into app_private.quiz_responses(response_id, user_id, attempt_id, question_id, selected_option_id, validity, is_correct, graded_at)
        values (('e3400000-0000-4000-8000-0000000033' || lpad(i::text, 2, '0'))::uuid, v_uid, 'e3400000-0000-4000-8000-000000002003', v_qid, null, 'OMITTED', null, '2026-12-09T08:15:00Z');
    end loop;
    perform pg_temp.submit_zero_valid_attempt('e3400000-0000-4000-8000-000000002003', 11, '2026-12-09T08:15:00Z');
end $$;

-- 1. Topic stats for mat1: 10 graded (6 valid, 9 errors = 5 wrong + 4 omitted), UDP and INVALID excluded
with s as (
    select pg_temp.f2_call('get_topic_stats', jsonb_build_object('material_id', 'e3400000-0000-4000-8000-000000000010'), null) -> 'data' -> 'items' -> 0 as item
)
select is(
    (select jsonb_build_array(item ->> 'status', (item ->> 'graded_question_count')::int, (item ->> 'valid_response_count')::int, (item ->> 'error_count')::int, round((item ->> 'error_rate')::numeric, 2)) from s),
    jsonb_build_array('AVAILABLE', 10, 6, 9, 0.90),
    'get_topic_stats counts 1 right, 5 wrong, 4 omitted as 9/10 with valid=6 and excludes UDP and legacy INVALID'
);

-- 2. Recommendation for mat1: evidence 9/10, valid=6, omitted chunks included, right & UDP chunks excluded, Vietnamese summary updated
with r as (
    select pg_temp.f2_call('create_revision_recommendation', jsonb_build_object(
        'recommendation_id', 'e3400000-0000-4000-8000-000000004001',
        'pending_action_id', 'e3400000-0000-4000-8000-000000004002',
        'material_id', 'e3400000-0000-4000-8000-000000000010',
        'topic', 'TCP', 'suggested_minutes', 45, 'priority', 0.5
    ), 'e3400000-0000-4000-8000-000000000003', 'f2-omit-rec1-key-001') as res
)
select is(
    (select jsonb_build_array(
        res ->> 'outcome',
        (res #>> '{data,revision_recommendation,evidence,graded_question_count}')::int,
        (res #>> '{data,revision_recommendation,evidence,valid_response_count}')::int,
        (res #>> '{data,revision_recommendation,evidence,error_count}')::int,
        jsonb_array_length(res #> '{data,revision_recommendation,evidence,chunk_ids}'),
        (res #> '{data,revision_recommendation,evidence,chunk_ids}') ? 'e3400000-0000-4000-8000-000000000109',
        (res #> '{data,revision_recommendation,evidence,chunk_ids}') ? 'e3400000-0000-4000-8000-000000000100',
        (res #> '{data,revision_recommendation,evidence,chunk_ids}') ? 'e3400000-0000-4000-8000-000000000110',
        (res #>> '{data,revision_recommendation,reason_summary}') like '%9/10 câu sai hoặc bỏ qua%'
    ) from r),
    jsonb_build_array('COMMITTED', 10, 6, 9, 9, true, false, false, true),
    'create_revision_recommendation computes 9/10 (valid=6), includes omitted TCP source chunks, excludes right & UDP chunks'
);

-- 3. Topic stats & recommendation for mat2 (all omitted 10/10, valid=0, UDP excluded)
with s as (
    select pg_temp.f2_call('get_topic_stats', jsonb_build_object('material_id', 'e3400000-0000-4000-8000-000000000011'), null) -> 'data' -> 'items' -> 0 as item
)
select is(
    (select jsonb_build_array(item ->> 'status', (item ->> 'graded_question_count')::int, (item ->> 'valid_response_count')::int, (item ->> 'error_count')::int, round((item ->> 'error_rate')::numeric, 2)) from s),
    jsonb_build_array('AVAILABLE', 10, 0, 10, 1.00),
    'get_topic_stats reports AVAILABLE 10/10 with valid=0 for all-omitted topic'
);

with r as (
    select pg_temp.f2_call('create_revision_recommendation', jsonb_build_object(
        'recommendation_id', 'e3400000-0000-4000-8000-000000004011',
        'pending_action_id', 'e3400000-0000-4000-8000-000000004012',
        'material_id', 'e3400000-0000-4000-8000-000000000011',
        'topic', 'TCP', 'suggested_minutes', 30, 'priority', 1
    ), 'e3400000-0000-4000-8000-000000000005', 'f2-omit-rec2-key-001',
    'e3400000-0000-4000-8000-000000000001', null, null, 'e3400000-0000-4000-8000-000000000007') as res
)
select is(
    (select jsonb_build_array(
        res ->> 'outcome',
        (res #>> '{data,revision_recommendation,evidence,graded_question_count}')::int,
        (res #>> '{data,revision_recommendation,evidence,valid_response_count}')::int,
        (res #>> '{data,revision_recommendation,evidence,error_count}')::int,
        jsonb_array_length(res #> '{data,revision_recommendation,evidence,chunk_ids}'),
        (res #> '{data,revision_recommendation,evidence,chunk_ids}') ? 'e3400000-0000-4000-8000-000000000210',
        (res #>> '{data,revision_recommendation,reason_summary}') like '%10/10 câu sai hoặc bỏ qua%'
    ) from r),
    jsonb_build_array('COMMITTED', 10, 0, 10, 10, false, true),
    'create_revision_recommendation includes omitted-only attempts (10/10, valid=0) and excludes UDP chunk'
);

-- 4. Guard validates legacy evidence without graded_question_count on insert & status transition, and rejects bad counts
do $$
declare
    v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
    v_conv3 uuid := 'e3400000-0000-4000-8000-000000000006';
    v_mat1 uuid := 'e3400000-0000-4000-8000-000000000010';
begin
    perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', v_uid::text, true);

    insert into app_private.pending_actions(
        action_id, user_id, conversation_id, intent, state, version, requires_review,
        draft_arguments, missing_fields, ambiguities
    ) values (
        'e3400000-0000-4000-8000-000000004022', v_uid, v_conv3,
        'ACCEPT_REVISION_RECOMMENDATION', 'AWAITING_APPROVAL', 1, false,
        jsonb_build_object('recommendation_id', 'e3400000-0000-4000-8000-000000004021'), '[]'::jsonb, '[]'::jsonb
    );

    insert into app_private.revision_recommendations(
        recommendation_id, user_id, material_id, conversation_id, pending_action_id, candidate_id,
        assessment_version, topic, suggested_minutes, priority, reason_summary, status, evidence, confidence_limit
    ) values (
        'e3400000-0000-4000-8000-000000004021', v_uid, v_mat1, v_conv3, 'e3400000-0000-4000-8000-000000004022', null,
        '1.0.0', 'TCP', 30, 0.5, 'Ghi nhận 3/4 câu trả lời sai (75.0%) ở chủ đề "TCP".', 'PROPOSED',
        jsonb_build_object(
            'attempt_ids', jsonb_build_array('e3400000-0000-4000-8000-000000002001'),
            'chunk_ids', jsonb_build_array('e3400000-0000-4000-8000-000000000101'),
            'valid_response_count', 4, 'error_count', 3, 'error_rate', 0.75
        ),
        jsonb_build_object('level', 'LOW', 'limitations', jsonb_build_array('Legacy snapshot.'))
    );

    update app_private.revision_recommendations
       set status = 'REJECTED'
     where recommendation_id = 'e3400000-0000-4000-8000-000000004021';

    update app_private.pending_actions
       set state = 'CANCELLED', version = version + 1
     where action_id = 'e3400000-0000-4000-8000-000000004022';
end $$;

select is(
    (select jsonb_build_array(status, evidence ? 'graded_question_count', (evidence ->> 'valid_response_count')::int)
     from app_private.revision_recommendations
     where recommendation_id = 'e3400000-0000-4000-8000-000000004021'),
    jsonb_build_array('REJECTED', false, 4),
    'legacy recommendation without graded_question_count transitions cleanly with immutable evidence'
);

-- 5. Guard rejects graded_question_count < valid_response_count, error_count < omitted count, and mismatched error_rate
select throws_ok(
    $$
    do $inner$
    declare
        v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
        v_conv uuid := 'e3400000-0000-4000-8000-000000000009';
    begin
        perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', v_uid::text, true);
        insert into app_private.conversation_records(conversation_id, user_id) values (v_conv, v_uid);
        insert into app_private.pending_actions(
            action_id, user_id, conversation_id, intent, state, version, requires_review,
            draft_arguments, missing_fields, ambiguities
        ) values (
            'e3400000-0000-4000-8000-000000004032', v_uid, v_conv,
            'ACCEPT_REVISION_RECOMMENDATION', 'AWAITING_APPROVAL', 1, false,
            jsonb_build_object('recommendation_id', 'e3400000-0000-4000-8000-000000004031'), '[]'::jsonb, '[]'::jsonb
        );
        insert into app_private.revision_recommendations(
            recommendation_id, user_id, material_id, conversation_id, pending_action_id, candidate_id,
            assessment_version, topic, suggested_minutes, priority, reason_summary, status, evidence, confidence_limit
        ) values (
            'e3400000-0000-4000-8000-000000004031', v_uid, 'e3400000-0000-4000-8000-000000000010',
            v_conv, 'e3400000-0000-4000-8000-000000004032', null,
            '1.0.0', 'TCP', 30, 0.5, 'Bad denominator', 'PROPOSED',
            jsonb_build_object(
                'attempt_ids', jsonb_build_array('e3400000-0000-4000-8000-000000002001'),
                'chunk_ids', jsonb_build_array('e3400000-0000-4000-8000-000000000101'),
                'graded_question_count', 5, 'valid_response_count', 6, 'error_count', 5, 'error_rate', 1
            ),
            jsonb_build_object('level', 'LOW', 'limitations', jsonb_build_array('Bad counts.'))
        );
    end $inner$;
    $$,
    '23514',
    'Invalid evidence counts',
    'guard rejects graded_question_count smaller than valid_response_count'
);

select throws_ok(
    $$
    do $inner$
    declare
        v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
        v_conv uuid := 'e3400000-0000-4000-8000-00000000000a';
    begin
        perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', v_uid::text, true);
        insert into app_private.conversation_records(conversation_id, user_id) values (v_conv, v_uid);
        insert into app_private.pending_actions(
            action_id, user_id, conversation_id, intent, state, version, requires_review,
            draft_arguments, missing_fields, ambiguities
        ) values (
            'e3400000-0000-4000-8000-000000004042', v_uid, v_conv,
            'ACCEPT_REVISION_RECOMMENDATION', 'AWAITING_APPROVAL', 1, false,
            jsonb_build_object('recommendation_id', 'e3400000-0000-4000-8000-000000004041'), '[]'::jsonb, '[]'::jsonb
        );
        insert into app_private.revision_recommendations(
            recommendation_id, user_id, material_id, conversation_id, pending_action_id, candidate_id,
            assessment_version, topic, suggested_minutes, priority, reason_summary, status, evidence, confidence_limit
        ) values (
            'e3400000-0000-4000-8000-000000004041', v_uid, 'e3400000-0000-4000-8000-000000000010',
            v_conv, 'e3400000-0000-4000-8000-000000004042', null,
            '1.0.0', 'TCP', 30, 0.5, 'Bad rate', 'PROPOSED',
            jsonb_build_object(
                'attempt_ids', jsonb_build_array('e3400000-0000-4000-8000-000000002001'),
                'chunk_ids', jsonb_build_array('e3400000-0000-4000-8000-000000000101'),
                'graded_question_count', 10, 'valid_response_count', 6, 'error_count', 5, 'error_rate', 0.8333333333333334
            ),
            jsonb_build_object('level', 'LOW', 'limitations', jsonb_build_array('Bad rate.'))
        );
    end $inner$;
    $$,
    '23514',
    'Invalid evidence error_rate',
    'guard rejects error_rate computed against valid_response_count instead of graded_question_count'
);

select throws_ok(
    $$
    do $inner$
    declare
        v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
        v_conv uuid := 'e3400000-0000-4000-8000-00000000000b';
    begin
        perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', v_uid::text, true);
        insert into app_private.conversation_records(conversation_id, user_id) values (v_conv, v_uid);
        insert into app_private.pending_actions(
            action_id, user_id, conversation_id, intent, state, version, requires_review,
            draft_arguments, missing_fields, ambiguities
        ) values (
            'e3400000-0000-4000-8000-000000004052', v_uid, v_conv,
            'ACCEPT_REVISION_RECOMMENDATION', 'AWAITING_APPROVAL', 1, false,
            jsonb_build_object('recommendation_id', 'e3400000-0000-4000-8000-000000004051'), '[]'::jsonb, '[]'::jsonb
        );
        insert into app_private.revision_recommendations(
            recommendation_id, user_id, material_id, conversation_id, pending_action_id, candidate_id,
            assessment_version, topic, suggested_minutes, priority, reason_summary, status, evidence, confidence_limit
        ) values (
            'e3400000-0000-4000-8000-000000004051', v_uid, 'e3400000-0000-4000-8000-000000000010',
            v_conv, 'e3400000-0000-4000-8000-000000004052', null,
            '1.0.0', 'TCP', 30, 0.5, 'Too few errors for omissions', 'PROPOSED',
            jsonb_build_object(
                'attempt_ids', jsonb_build_array('e3400000-0000-4000-8000-000000002001'),
                'chunk_ids', jsonb_build_array('e3400000-0000-4000-8000-000000000101'),
                'graded_question_count', 10, 'valid_response_count', 6, 'error_count', 3, 'error_rate', 0.3
            ),
            jsonb_build_object('level', 'LOW', 'limitations', jsonb_build_array('Bad omitted lower bound.'))
        );
    end $inner$;
    $$,
    '23514',
    'Invalid evidence counts',
    'guard rejects error_count smaller than graded_question_count minus valid_response_count'
);

select throws_ok(
    $$
    do $inner$
    declare
        v_uid uuid := 'e3400000-0000-4000-8000-000000000001';
        v_conv uuid := 'e3400000-0000-4000-8000-00000000000c';
    begin
        perform set_config('request.jwt.claims', jsonb_build_object('sub', v_uid, 'role', 'authenticated')::text, true);
        perform set_config('request.jwt.claim.sub', v_uid::text, true);
        insert into app_private.conversation_records(conversation_id, user_id) values (v_conv, v_uid);
        insert into app_private.pending_actions(
            action_id, user_id, conversation_id, intent, state, version, requires_review,
            draft_arguments, missing_fields, ambiguities
        ) values (
            'e3400000-0000-4000-8000-000000004062', v_uid, v_conv,
            'ACCEPT_REVISION_RECOMMENDATION', 'AWAITING_APPROVAL', 1, false,
            jsonb_build_object('recommendation_id', 'e3400000-0000-4000-8000-000000004061'), '[]'::jsonb, '[]'::jsonb
        );
        insert into app_private.revision_recommendations(
            recommendation_id, user_id, material_id, conversation_id, pending_action_id, candidate_id,
            assessment_version, topic, suggested_minutes, priority, reason_summary, status, evidence, confidence_limit
        ) values (
            'e3400000-0000-4000-8000-000000004061', v_uid, 'e3400000-0000-4000-8000-000000000010',
            v_conv, 'e3400000-0000-4000-8000-000000004062', null,
            '1.0.0', 'TCP', 30, 0.5, 'Legacy zero valid', 'PROPOSED',
            jsonb_build_object(
                'attempt_ids', jsonb_build_array('e3400000-0000-4000-8000-000000002001'),
                'chunk_ids', jsonb_build_array('e3400000-0000-4000-8000-000000000101'),
                'valid_response_count', 0, 'error_count', 1, 'error_rate', 1
            ),
            jsonb_build_object('level', 'LOW', 'limitations', jsonb_build_array('Legacy zero valid.'))
        );
    end $inner$;
    $$,
    '23514',
    'Invalid recommendation evidence contract',
    'schema rejects legacy evidence with valid_response_count=0 when graded_question_count is absent'
);

-- 6. Foreign owner cannot read mat1 stats
select is(
    pg_temp.f2_call('get_topic_stats', jsonb_build_object('material_id', 'e3400000-0000-4000-8000-000000000010'),
        null, 'f2-omit-foreign-001', 'e3400000-0000-4000-8000-000000000002') #>> '{error,code}',
    'ENTITY_NOT_FOUND',
    'foreign user cannot read another owner topic stats'
);

select * from finish();
rollback;
