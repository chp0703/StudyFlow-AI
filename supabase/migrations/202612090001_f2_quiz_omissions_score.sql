-- F2 quiz submission scoring over total_questions (including 0 for all-omitted)
-- and rejection of INVALID saved selections at submission time.

alter table app_private.quiz_attempts
    drop constraint quiz_attempts_status_shape_check,
    add constraint quiz_attempts_status_shape_check check (
        (
            status = 'IN_PROGRESS'
            and submitted_at is null
            and valid_response_count = 0
            and correct_count = 0
            and incorrect_count = 0
            and omitted_count = total_questions
            and score_percent is null
        )
        or (
            status = 'SUBMITTED'
            and submitted_at is not null
            and (
                (valid_response_count = 0 and (score_percent is null or score_percent = 0))
                or (valid_response_count > 0 and score_percent is not null)
            )
        )
    );

create or replace function app_api.submit_quiz_attempt(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    v_error jsonb := app_private.precheck(p_request, 'submit_quiz_attempt', 'SubmitQuizAttemptArguments');
    v_uid uuid;
    v_key text := p_request #>> '{execution_context,idempotency_key}';
    v_args jsonb := p_request -> 'arguments';
    v_attempt_id uuid;
    v_submitted_at timestamptz;
    v_fp text;
    v_reply jsonb;
    v_attempt app_private.quiz_attempts;
    v_question app_private.question_drafts;
    v_saved app_private.quiz_responses;
    v_has_saved boolean;
    v_item jsonb;
    v_qid uuid;
    v_idx integer := 0;
    v_selected text;
    v_exp_validity text;
    v_exp_correct boolean;
    v_item_correct boolean;
    v_valid_cnt integer := 0;
    v_correct_cnt integer := 0;
    v_incorrect_cnt integer := 0;
    v_omitted_cnt integer := 0;
    v_exp_score numeric(5,2);
    v_arg_score numeric(5,2);
    v_expected_version_num numeric;
    v_expected_response_version bigint;
    v_responses_json jsonb;
    v_result jsonb;
begin
    if v_error is not null then
        return v_error;
    end if;
    v_uid := app_private.current_uid();
    if v_key is null then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'An idempotency key is required.');
    end if;

    v_fp := app_private.domain_fingerprint(
        v_uid,
        'submit_quiz_attempt',
        jsonb_build_object('attempt_id', v_args -> 'attempt_id')
    );

    begin
        v_reply := app_private.idempotent_reply(p_request, v_uid, 'submit_quiz_attempt', v_key, v_fp);
        if v_reply is not null then
            if v_reply ->> 'outcome' = 'COMMITTED' and v_args -> 'include_replay_status' = 'true'::jsonb then
                return jsonb_set(v_reply, '{outcome}', '"READ"'::jsonb);
            end if;
            return v_reply;
        end if;

        perform app_private.lock_owner(v_uid, p_request);

        v_reply := app_private.idempotent_reply(p_request, v_uid, 'submit_quiz_attempt', v_key, v_fp);
        if v_reply is not null then
            if v_reply ->> 'outcome' = 'COMMITTED' and v_args -> 'include_replay_status' = 'true'::jsonb then
                return jsonb_set(v_reply, '{outcome}', '"READ"'::jsonb);
            end if;
            return v_reply;
        end if;

        v_attempt_id := (v_args ->> 'attempt_id')::uuid;
        v_submitted_at := (v_args ->> 'submitted_at')::timestamptz;

        select *
        into v_attempt
        from app_private.quiz_attempts a
        where a.attempt_id = v_attempt_id
          and a.user_id = v_uid;

        if not found then
            return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Quiz attempt not found.');
        end if;

        if v_attempt.status = 'SUBMITTED' then
            return app_private.error_result(
                p_request,
                'STALE_ENTITY_VERSION',
                'Quiz attempt has already been submitted.'
            );
        end if;

        if v_args ? 'expected_response_version' then
            if jsonb_typeof(v_args -> 'expected_response_version') <> 'number' then
                return app_private.error_result(
                    p_request,
                    'INVALID_PARAMETER',
                    'expected_response_version must be a non-negative safe integer.'
                );
            end if;
            v_expected_version_num := (v_args -> 'expected_response_version')::numeric;
            if v_expected_version_num <> trunc(v_expected_version_num)
               or v_expected_version_num < 0
               or v_expected_version_num > 9007199254740991 then
                return app_private.error_result(
                    p_request,
                    'INVALID_PARAMETER',
                    'expected_response_version must be a non-negative safe integer.'
                );
            end if;
            v_expected_response_version := v_expected_version_num::bigint;
            if v_attempt.response_version <> v_expected_response_version then
                return jsonb_set(
                    app_private.error_result(
                        p_request,
                        'STALE_ENTITY_VERSION',
                        'Quiz attempt responses have changed since context was loaded.'
                    ),
                    '{error,field}',
                    to_jsonb('expected_response_version'::text)
                );
            end if;
        end if;

        if jsonb_array_length(v_args -> 'graded_responses') <> v_attempt.total_questions then
            return app_private.error_result(
                p_request,
                'INVALID_PARAMETER',
                'Graded responses count does not match attempt questions.'
            );
        end if;

        for v_idx in 0 .. (v_attempt.total_questions - 1) loop
            v_qid := (v_attempt.question_ids ->> v_idx)::uuid;
            v_item := (v_args -> 'graded_responses') -> v_idx;

            select *
            into v_question
            from app_private.question_drafts q
            where q.question_id = v_qid
              and q.user_id = v_uid
              and q.material_id = v_attempt.material_id;

            if not found then
                return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Question not found.');
            end if;

            if v_question.status <> 'VERIFIED' then
                return app_private.error_result(
                    p_request,
                    'STALE_ENTITY_VERSION',
                    'Only VERIFIED questions can be graded.'
                );
            end if;

            select *
            into v_saved
            from app_private.quiz_responses r
            where r.attempt_id = v_attempt_id
              and r.question_id = v_qid
              and r.user_id = v_uid;
            v_has_saved := found;

            v_selected := case when v_has_saved then v_saved.selected_option_id else null end;
            if v_selected is null then
                v_exp_validity := 'OMITTED';
                v_exp_correct := null;
            elsif exists (
                select 1
                from jsonb_array_elements(v_question.options) opt
                where opt ->> 'option_id' = v_selected
            ) then
                v_exp_validity := 'VALID';
                v_exp_correct := (v_selected = v_question.answer_key);
            else
                return jsonb_set(
                    app_private.error_result(
                        p_request,
                        'INVALID_PARAMETER',
                        format(
                            'Câu %s có lựa chọn không hợp lệ. Vui lòng chọn lại đáp án hợp lệ hoặc bỏ chọn trước khi nộp bài.',
                            v_idx + 1
                        )
                    ),
                    '{error,field}',
                    to_jsonb('selected_option_id'::text)
                );
            end if;

            v_item_correct := case
                when v_item -> 'is_correct' = 'null'::jsonb then null
                else (v_item ->> 'is_correct')::boolean
            end;

            if (v_item ->> 'attempt_id')::uuid is distinct from v_attempt_id
               or (v_item ->> 'question_id')::uuid is distinct from v_qid
               or (v_item ->> 'user_id')::uuid is distinct from v_uid
               or (case when v_item -> 'selected_option_id' = 'null'::jsonb then null else v_item ->> 'selected_option_id' end)
                  is distinct from v_selected
               or (v_item ->> 'validity') is distinct from v_exp_validity
               or v_item_correct is distinct from v_exp_correct
               or v_item -> 'graded_at' = 'null'::jsonb then
                return app_private.error_result(
                    p_request,
                    'INVALID_PARAMETER',
                    'Graded response item does not match persisted attempt responses and verified answer key.'
                );
            end if;

            if v_exp_validity = 'VALID' then
                v_valid_cnt := v_valid_cnt + 1;
                if v_exp_correct then
                    v_correct_cnt := v_correct_cnt + 1;
                else
                    v_incorrect_cnt := v_incorrect_cnt + 1;
                end if;
            end if;
        end loop;

        v_omitted_cnt := v_attempt.total_questions - v_valid_cnt;
        v_exp_score := round((v_correct_cnt::numeric * 100.0) / v_attempt.total_questions::numeric, 2);
        v_arg_score := case
            when v_args -> 'score_percent' = 'null'::jsonb then null
            else round((v_args ->> 'score_percent')::numeric, 2)
        end;

        if (v_args ->> 'valid_response_count')::integer is distinct from v_valid_cnt
           or (v_args ->> 'correct_count')::integer is distinct from v_correct_cnt
           or (v_args ->> 'incorrect_count')::integer is distinct from v_incorrect_cnt
           or (v_args ->> 'omitted_count')::integer is distinct from v_omitted_cnt
           or v_arg_score is distinct from v_exp_score then
            return app_private.error_result(
                p_request,
                'INVALID_PARAMETER',
                'Grading summary counts or score_percent do not match deterministic grading rules.'
            );
        end if;

        for v_idx in 0 .. (v_attempt.total_questions - 1) loop
            v_item := (v_args -> 'graded_responses') -> v_idx;
            insert into app_private.quiz_responses (
                response_id,
                attempt_id,
                question_id,
                user_id,
                selected_option_id,
                validity,
                is_correct,
                graded_at,
                created_at,
                updated_at
            )
            values (
                (v_item ->> 'response_id')::uuid,
                v_attempt_id,
                (v_item ->> 'question_id')::uuid,
                v_uid,
                case when v_item -> 'selected_option_id' = 'null'::jsonb then null else v_item ->> 'selected_option_id' end,
                v_item ->> 'validity',
                case when v_item -> 'is_correct' = 'null'::jsonb then null else (v_item ->> 'is_correct')::boolean end,
                v_submitted_at,
                (v_item ->> 'created_at')::timestamptz,
                v_submitted_at
            )
            on conflict (attempt_id, question_id) do update
            set validity = excluded.validity,
                is_correct = excluded.is_correct,
                graded_at = excluded.graded_at,
                updated_at = excluded.updated_at;
        end loop;

        update app_private.quiz_attempts
        set status = 'SUBMITTED',
            valid_response_count = v_valid_cnt,
            correct_count = v_correct_cnt,
            incorrect_count = v_incorrect_cnt,
            omitted_count = v_omitted_cnt,
            score_percent = v_exp_score,
            submitted_at = v_submitted_at,
            updated_at = v_submitted_at
        where attempt_id = v_attempt_id
          and user_id = v_uid
        returning * into v_attempt;

        select coalesce(
            jsonb_agg(app_private.quiz_response_json(r) order by q.ord),
            '[]'::jsonb
        )
        into v_responses_json
        from jsonb_array_elements_text(v_attempt.question_ids) with ordinality as q(qid, ord)
        join app_private.quiz_responses r
          on r.attempt_id = v_attempt.attempt_id
         and r.question_id = q.qid::uuid
         and r.user_id = v_uid;

        v_result := app_private.ok_result(
            p_request,
            'COMMITTED',
            jsonb_build_object(
                'attempt', app_private.quiz_attempt_json(v_attempt),
                'responses', v_responses_json
            )
        );

        insert into app_private.idempotency_records (
            user_id,
            operation,
            idempotency_key,
            request_fingerprint,
            state,
            result_reference_or_response,
            expires_at
        )
        values (
            v_uid,
            'submit_quiz_attempt',
            v_key,
            v_fp,
            'COMPLETED',
            v_result,
            clock_timestamp() + interval '7 days'
        );
        return v_result;
    exception when others then
        return app_private.failure(p_request, sqlstate);
    end;
end $$;

alter function app_api.submit_quiz_attempt(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.submit_quiz_attempt(jsonb) from public, anon;
grant execute on function app_api.submit_quiz_attempt(jsonb) to authenticated;
