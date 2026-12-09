-- F2 topic stats and revision recommendations count graded VALID and genuine OMITTED responses
-- in graded_question_count, treat wrong VALID and genuine OMITTED responses as error_count and
-- source evidence, exclude legacy INVALID responses, and preserve immutable historical evidence.

create or replace function app_api.get_topic_stats(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    v_error jsonb := app_private.precheck(p_request, 'get_topic_stats', 'GetTopicStatsArguments');
    v_uid uuid;
    v_material_id uuid;
    v_items jsonb;
begin
    if v_error is not null then
        return v_error;
    end if;
    v_uid := app_private.current_uid();
    v_material_id := (p_request #>> '{arguments,material_id}')::uuid;
    begin
        if v_material_id is not null and not exists (
            select 1 from app_private.materials m
            where m.user_id = v_uid and m.material_id = v_material_id
        ) then
            return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Material not found.');
        end if;

        with topics as (
            select distinct m.material_id, t.topic
            from app_private.materials m
            cross join lateral jsonb_array_elements_text(m.topics) t(topic)
            where m.user_id = v_uid and m.status = 'READY'
              and (v_material_id is null or m.material_id = v_material_id)
        ), graded as (
            select a.material_id, q.topic,
                   count(*) as graded_count,
                   count(*) filter (where r.validity = 'VALID') as valid_count,
                   count(*) filter (
                       where (r.validity = 'VALID' and r.is_correct = false)
                          or (r.validity = 'OMITTED' and r.selected_option_id is null and r.is_correct is null)
                   ) as error_count,
                   max(a.submitted_at) as last_attempt_at
            from app_private.quiz_responses r
            join app_private.quiz_attempts a
              on a.user_id = r.user_id and a.attempt_id = r.attempt_id
            join app_private.question_drafts q
              on q.user_id = r.user_id and q.question_id = r.question_id
             and q.material_id = a.material_id
            where r.user_id = v_uid and a.status = 'SUBMITTED' and q.status = 'VERIFIED'
              and r.graded_at is not null
              and (
                  (r.validity = 'VALID' and r.is_correct is not null)
                  or (r.validity = 'OMITTED' and r.selected_option_id is null and r.is_correct is null)
              )
              and a.question_ids ? r.question_id::text
              and (v_material_id is null or a.material_id = v_material_id)
            group by a.material_id, q.topic
        )
        select coalesce(jsonb_agg(jsonb_build_object(
            'material_id', t.material_id, 'topic', t.topic,
            'status', case when coalesce(g.graded_count, 0) = 0 then 'INSUFFICIENT_DATA' else 'AVAILABLE' end,
            'graded_question_count', coalesce(g.graded_count, 0),
            'valid_response_count', coalesce(g.valid_count, 0),
            'error_count', coalesce(g.error_count, 0),
            'error_rate', g.error_count::numeric / nullif(g.graded_count, 0),
            'last_attempt_at', app_private.iso(g.last_attempt_at)
        ) order by t.material_id, t.topic), '[]'::jsonb)
        into v_items
        from topics t left join graded g using (material_id, topic);

        return app_private.ok_result(p_request, 'READ', jsonb_build_object(
            'assessment_version', '1.0.0', 'material_id', v_material_id, 'items', v_items
        ));
    exception when others then
        return app_private.failure(p_request, sqlstate);
    end;
end $$;

alter function app_api.get_topic_stats(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.get_topic_stats(jsonb) from public, anon;
grant execute on function app_api.get_topic_stats(jsonb) to authenticated;

create or replace function app_private.guard_revision_recommendations()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_valid integer;
  v_graded integer;
  v_err integer;
  v_rate numeric;
begin
  if tg_op = 'DELETE' then
    raise exception 'Deleting revision_recommendations is forbidden' using errcode = '42501';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'PROPOSED' or new.candidate_id is not null then
      raise exception 'Initial revision_recommendation must be PROPOSED with null candidate_id' using errcode = '23514';
    end if;
    if new.user_id <> app_private.current_uid() then
      raise exception 'Owner mismatch on insert' using errcode = '42501';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if old.status <> 'PROPOSED' or new.status not in ('ACCEPTED', 'REJECTED') then
      raise exception 'Invalid status transition from % to %', old.status, new.status using errcode = '23514';
    end if;
    if new.recommendation_id <> old.recommendation_id
       or new.user_id <> old.user_id
       or new.material_id <> old.material_id
       or new.conversation_id <> old.conversation_id
       or new.pending_action_id <> old.pending_action_id
       or new.assessment_version <> old.assessment_version
       or new.topic <> old.topic
       or new.suggested_minutes <> old.suggested_minutes
       or new.priority <> old.priority
       or new.reason_summary <> old.reason_summary
       or new.evidence is distinct from old.evidence
       or new.confidence_limit is distinct from old.confidence_limit
       or new.created_at <> old.created_at then
      raise exception 'Immutable fields on revision_recommendations cannot be modified' using errcode = '42501';
    end if;
    new.updated_at := now();
  end if;

  if not app_private.matches_contract('RecommendationEvidence', new.evidence)
     or not app_private.matches_contract('ConfidenceLimit', new.confidence_limit) then
    raise exception 'Invalid recommendation evidence contract' using errcode='23514';
  end if;

  -- Validate evidence and confidence_limit contracts; fallback to valid_response_count for historical evidence.
  v_valid := (new.evidence ->> 'valid_response_count')::integer;
  v_graded := coalesce((new.evidence ->> 'graded_question_count')::integer, v_valid);
  v_err := (new.evidence ->> 'error_count')::integer;
  v_rate := (new.evidence ->> 'error_rate')::numeric;

  if v_valid is null or v_valid < 0
     or v_graded is null or v_graded <= 0
     or v_graded < v_valid
     or v_err is null or v_err <= 0
     or v_err < (v_graded - v_valid)
     or v_err > v_graded then
    raise exception 'Invalid evidence counts' using errcode = '23514';
  end if;
  if v_rate is null or abs(v_rate - (v_err::numeric / v_graded::numeric)) > 1e-12 then
    raise exception 'Invalid evidence error_rate' using errcode = '23514';
  end if;
  if coalesce(new.confidence_limit ->> 'level', '') <> 'LOW' then
    raise exception 'confidence_limit.level must be LOW' using errcode = '23514';
  end if;

  return new;
end;
$$;

alter function app_private.guard_revision_recommendations() owner to sf_rpc_owner;
revoke all on function app_private.guard_revision_recommendations() from public, anon, authenticated;

create or replace function app_api.create_revision_recommendation(p_request jsonb)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  v_err jsonb;
  v_uid uuid;
  v_args jsonb;
  v_ctx jsonb;
  v_conv_id uuid;
  v_idem_key text;
  v_rec_id uuid;
  v_action_id uuid;
  v_mat_id uuid;
  v_topic text;
  v_minutes integer;
  v_priority numeric;
  v_fp text;
  v_saved jsonb;
  v_mat app_private.materials;
  v_graded_count integer := 0;
  v_valid_count integer := 0;
  v_error_count integer := 0;
  v_distinct_q_count integer := 0;
  v_attempt_ids jsonb := '[]'::jsonb;
  v_wrong_q_ids uuid[] := '{}'::uuid[];
  v_chunk_ids jsonb := '[]'::jsonb;
  v_total_source_count integer := 0;
  v_error_rate numeric;
  v_limitations jsonb := '[]'::jsonb;
  v_reason text;
  v_evidence jsonb;
  v_confidence jsonb;
  v_action app_private.pending_actions;
  v_rec app_private.revision_recommendations;
  v_sources jsonb;
  v_presentation jsonb;
  v_stored jsonb;
  v_result jsonb;
begin
  v_err := app_private.precheck(p_request, 'create_revision_recommendation', 'CreateRevisionRecommendationArguments');
  if v_err is not null then
    return v_err;
  end if;

  v_uid := app_private.current_uid();
  v_args := p_request -> 'arguments';
  v_ctx := p_request -> 'execution_context';

  v_idem_key := nullif(btrim(coalesce(v_ctx ->> 'idempotency_key', '')), '');
  if v_idem_key is null then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Thiếu idempotency_key.');
  end if;

  begin
    v_conv_id := (v_ctx ->> 'conversation_id')::uuid;
  exception when others then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'conversation_id không hợp lệ.');
  end;
  if v_conv_id is null then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Thiếu conversation_id.');
  end if;

  v_rec_id := (v_args ->> 'recommendation_id')::uuid;
  v_action_id := (v_args ->> 'pending_action_id')::uuid;
  v_mat_id := (v_args ->> 'material_id')::uuid;
  v_topic := v_args ->> 'topic';
  v_minutes := (v_args ->> 'suggested_minutes')::integer;
  v_priority := (v_args ->> 'priority')::numeric;

  v_fp := app_private.domain_fingerprint(
    v_uid,
    'create_revision_recommendation',
    jsonb_build_object(
      'conversation_id', v_conv_id,
      'material_id', v_mat_id,
      'topic', v_topic,
      'suggested_minutes', v_minutes,
      'priority', v_priority
    )
  );

  v_saved := app_private.idempotent_reply(p_request, v_uid, 'create_revision_recommendation', v_idem_key, v_fp);
  if v_saved is not null then
    return v_saved;
  end if;

  perform app_private.lock_owner(v_uid, p_request);

  v_saved := app_private.idempotent_reply(p_request, v_uid, 'create_revision_recommendation', v_idem_key, v_fp);
  if v_saved is not null then
    return v_saved;
  end if;

  select * into v_mat
  from app_private.materials m
  where m.user_id = v_uid
    and m.material_id = v_mat_id
    and m.status = 'READY';

  if not found then
    return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Không tìm thấy tài liệu sẵn sàng trong cuộc trò chuyện này.');
  end if;

  if not (v_mat.topics ? v_topic) then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Chủ đề không thuộc tài liệu đã chọn.');
  end if;

  if exists (
    select 1
    from app_private.pending_actions pa
    where pa.user_id = v_uid
      and pa.conversation_id = v_conv_id
      and pa.state in ('AWAITING_APPROVAL', 'AWAITING_CONFIRMATION', 'AWAITING_CLARIFICATION')
  ) then
    return app_private.error_result(p_request, 'ACTION_REVIEW_REQUIRED', 'Đang có hành động chờ xác nhận trong cuộc trò chuyện này.');
  end if;

  with eligible_attempts as (
    select qa.attempt_id, qa.submitted_at, qa.question_ids
    from app_private.quiz_attempts qa
    where qa.user_id = v_uid
      and qa.material_id = v_mat_id
      and qa.status = 'SUBMITTED'
      and exists (
        select 1
        from app_private.quiz_responses qr
        join app_private.question_drafts qd
          on qd.user_id = v_uid
         and qd.question_id = qr.question_id
        where qr.user_id = v_uid
          and qr.attempt_id = qa.attempt_id
          and qr.graded_at is not null
          and (
            (qr.validity = 'VALID' and qr.is_correct is not null)
            or (qr.validity = 'OMITTED' and qr.selected_option_id is null and qr.is_correct is null)
          )
          and qd.material_id = v_mat_id
          and qd.topic = v_topic
          and qd.status = 'VERIFIED'
          and qa.question_ids ? qr.question_id::text
      )
    order by qa.submitted_at desc, qa.attempt_id desc
    limit 50
  ),
  eligible_responses as (
    select
      ea.attempt_id,
      ea.submitted_at,
      qr.question_id,
      qr.validity,
      qr.selected_option_id,
      qr.is_correct
    from eligible_attempts ea
    join app_private.quiz_responses qr
      on qr.user_id = v_uid
     and qr.attempt_id = ea.attempt_id
    join app_private.question_drafts qd
      on qd.user_id = v_uid
     and qd.question_id = qr.question_id
    where qr.graded_at is not null
      and (
        (qr.validity = 'VALID' and qr.is_correct is not null)
        or (qr.validity = 'OMITTED' and qr.selected_option_id is null and qr.is_correct is null)
      )
      and qd.material_id = v_mat_id
      and qd.topic = v_topic
      and qd.status = 'VERIFIED'
      and ea.question_ids ? qr.question_id::text
  )
  select
    count(*)::integer,
    count(*) filter (where er.validity = 'VALID')::integer,
    count(*) filter (
      where (er.validity = 'VALID' and er.is_correct = false)
         or (er.validity = 'OMITTED' and er.selected_option_id is null and er.is_correct is null)
    )::integer,
    count(distinct er.question_id)::integer,
    coalesce((select jsonb_agg(ea.attempt_id order by ea.submitted_at desc, ea.attempt_id desc) from eligible_attempts ea), '[]'::jsonb),
    coalesce(
      array_agg(distinct er.question_id) filter (
        where (er.validity = 'VALID' and er.is_correct = false)
           or (er.validity = 'OMITTED' and er.selected_option_id is null and er.is_correct is null)
      ),
      '{}'::uuid[]
    )
  into v_graded_count, v_valid_count, v_error_count, v_distinct_q_count, v_attempt_ids, v_wrong_q_ids
  from eligible_responses er;

  if v_graded_count = 0 then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Chưa có dữ liệu làm bài đã chấm cho chủ đề này.');
  end if;

  if v_error_count = 0 then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Chưa ghi nhận câu sai hoặc bỏ qua nào cho chủ đề này.');
  end if;

  with distinct_sources as (
    select distinct mc.chunk_id, mc.page, mc.chunk_index
    from app_private.question_draft_sources qds
    join app_private.material_chunks mc
      on mc.user_id = v_uid
     and mc.material_id = v_mat_id
     and mc.chunk_id = qds.chunk_id
    where qds.user_id = v_uid
      and qds.material_id = v_mat_id
      and qds.question_id = any(v_wrong_q_ids)
      and mc.topic = v_topic
  ),
  limited_sources as (
    select ds.chunk_id, ds.page, ds.chunk_index
    from distinct_sources ds
    order by ds.page asc, ds.chunk_index asc, ds.chunk_id asc
    limit 50
  )
  select
    (select count(*)::integer from distinct_sources),
    coalesce((select jsonb_agg(ls.chunk_id order by ls.page asc, ls.chunk_index asc, ls.chunk_id asc) from limited_sources ls), '[]'::jsonb)
  into v_total_source_count, v_chunk_ids;

  if v_total_source_count = 0 then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Không tìm thấy đoạn tài liệu nguồn liên quan đến các câu sai hoặc bỏ qua.');
  end if;

  v_error_rate := v_error_count::numeric / v_graded_count::numeric;

  v_evidence := jsonb_build_object(
    'graded_question_count', v_graded_count,
    'valid_response_count', v_valid_count,
    'error_count', v_error_count,
    -- Store the wire float representation so Python review round trips preserve the snapshot.
    'error_rate', to_jsonb(v_error_count::double precision / v_graded_count::double precision),
    'chunk_ids', v_chunk_ids,
    'attempt_ids', v_attempt_ids
  );

  v_limitations := jsonb_build_array(
    'Chỉ tổng hợp tối đa 50 lượt làm bài gần nhất, không phản ánh toàn bộ lịch sử học tập.',
    format('Dựa trên %s câu đã chấm (%s câu đã trả lời hợp lệ, %s câu sai hoặc bỏ qua) qua %s lượt làm bài.', v_graded_count, v_valid_count, v_error_count, jsonb_array_length(v_attempt_ids)),
    'Chỉ phản ánh các đoạn tài liệu đã được kiểm tra, không đo lường toàn bộ mức độ thành thạo.'
  );

  if v_graded_count > v_distinct_q_count then
    v_limitations := v_limitations || jsonb_build_array('Có câu hỏi được lặp lại nhiều lần trong mẫu thống kê.');
  end if;

  if v_total_source_count > 50 then
    v_limitations := v_limitations || jsonb_build_array('Danh sách đoạn tài liệu nguồn đã được giới hạn tối đa 50 đoạn.');
  end if;

  v_confidence := jsonb_build_object(
    'level', 'LOW',
    'limitations', v_limitations
  );

  v_reason := format(
    'Ghi nhận %s/%s câu sai hoặc bỏ qua (%s%%) ở chủ đề "%s". Thời lượng %s phút và mức ưu tiên %s do người dùng chọn.',
    v_error_count,
    v_graded_count,
    round(v_error_rate * 100, 1),
    v_topic,
    v_minutes,
    v_priority
  );

  begin
    insert into app_private.pending_actions (
      action_id,
      user_id,
      conversation_id,
      intent,
      state,
      version,
      requires_review,
      draft_arguments,
      missing_fields,
      ambiguities,
      candidate_id,
      proposal_id,
      depends_on_action_id
    ) values (
      v_action_id,
      v_uid,
      v_conv_id,
      'ACCEPT_REVISION_RECOMMENDATION',
      'AWAITING_APPROVAL',
      1,
      false,
      jsonb_build_object('recommendation_id', v_rec_id),
      '[]'::jsonb,
      '[]'::jsonb,
      null,
      null,
      null
    ) returning * into v_action;

    insert into app_private.revision_recommendations (
      recommendation_id,
      user_id,
      material_id,
      conversation_id,
      pending_action_id,
      candidate_id,
      assessment_version,
      topic,
      suggested_minutes,
      priority,
      reason_summary,
      status,
      evidence,
      confidence_limit
    ) values (
      v_rec_id,
      v_uid,
      v_mat_id,
      v_conv_id,
      v_action_id,
      null,
      '1.0.0',
      v_topic,
      v_minutes,
      v_priority,
      v_reason,
      'PROPOSED',
      v_evidence,
      v_confidence
    ) returning * into v_rec;

    v_sources := app_private.revision_source_chunks(v_uid, v_rec.evidence);

    v_presentation := jsonb_build_object(
      'kind', 'ACTION_PRESENTATION',
      'pending_action', app_private.pending_json(v_action),
      'candidate', null,
      'proposal', null,
      'normalized_command', null,
      'effective_policy', null,
      'schedule_confirmation', null,
      'revision_recommendation', app_private.revision_json(v_rec),
      'revision_source_chunks', v_sources
    );

    v_err := app_private.store_presentation(p_request, v_uid, v_action, v_presentation);
    if v_err is not null then raise exception using errcode='P0001', message=v_err #>> '{error,code}'; end if;
    select presentation into v_stored from app_private.action_presentations where user_id=v_uid and action_id=v_action.action_id and action_version=v_action.version;
    v_result := app_private.ok_result(p_request, 'COMMITTED', v_stored);

    insert into app_private.idempotency_records (
      user_id,
      operation,
      idempotency_key,
      request_fingerprint,
      state,
      result_reference_or_response,
      expires_at
    ) values (
      v_uid,
      'create_revision_recommendation',
      v_idem_key,
      v_fp,
      'COMPLETED',
      v_result,
      now() + interval '7 days'
    );

    return v_result;
  exception when others then
    return app_private.failure(p_request, sqlstate);
  end;
end;
$function$;

alter function app_api.create_revision_recommendation(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.create_revision_recommendation(jsonb) from public, anon;
grant execute on function app_api.create_revision_recommendation(jsonb) to authenticated;
