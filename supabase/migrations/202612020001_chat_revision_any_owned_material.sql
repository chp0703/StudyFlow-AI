-- Chat revision recommendations accept any READY material the user owns (F2 or F3), not only this conversation's or F3 ones.
CREATE OR REPLACE FUNCTION app_api.create_revision_recommendation(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
          and qr.validity = 'VALID' and qr.graded_at is not null and qr.is_correct is not null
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
      qr.is_correct
    from eligible_attempts ea
    join app_private.quiz_responses qr
      on qr.user_id = v_uid
     and qr.attempt_id = ea.attempt_id
    join app_private.question_drafts qd
      on qd.user_id = v_uid
     and qd.question_id = qr.question_id
    where qr.validity = 'VALID' and qr.graded_at is not null and qr.is_correct is not null
      and qd.material_id = v_mat_id
      and qd.topic = v_topic
      and qd.status = 'VERIFIED'
      and ea.question_ids ? qr.question_id::text
  )
  select
    count(*)::integer,
    count(*) filter (where not er.is_correct)::integer,
    count(distinct er.question_id)::integer,
    coalesce((select jsonb_agg(ea.attempt_id order by ea.submitted_at desc, ea.attempt_id desc) from eligible_attempts ea), '[]'::jsonb),
    coalesce(array_agg(distinct er.question_id) filter (where not er.is_correct), '{}'::uuid[])
  into v_valid_count, v_error_count, v_distinct_q_count, v_attempt_ids, v_wrong_q_ids
  from eligible_responses er;

  if v_valid_count = 0 then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Chưa có dữ liệu làm bài hợp lệ cho chủ đề này.');
  end if;

  if v_error_count = 0 then
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Chưa ghi nhận câu trả lời sai nào cho chủ đề này.');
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
    return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Không tìm thấy đoạn tài liệu nguồn liên quan đến các câu trả lời sai.');
  end if;

  v_error_rate := v_error_count::numeric / v_valid_count::numeric;

  v_evidence := jsonb_build_object(
    'valid_response_count', v_valid_count,
    'error_count', v_error_count,
    -- Store the wire float representation so Python review round trips preserve the snapshot.
    'error_rate', to_jsonb(v_error_count::double precision / v_valid_count::double precision),
    'chunk_ids', v_chunk_ids,
    'attempt_ids', v_attempt_ids
  );

  v_limitations := jsonb_build_array(
    'Chỉ tổng hợp tối đa 50 lượt làm bài gần nhất, không phản ánh toàn bộ lịch sử học tập.',
    format('Dựa trên %s lượt trả lời hợp lệ (%s lỗi) qua %s lượt làm bài.', v_valid_count, v_error_count, jsonb_array_length(v_attempt_ids)),
    'Chỉ phản ánh các đoạn tài liệu đã được kiểm tra, không đo lường toàn bộ mức độ thành thạo.'
  );

  if v_valid_count > v_distinct_q_count then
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
    'Ghi nhận %s/%s câu trả lời sai (%s%%) ở chủ đề "%s". Thời lượng %s phút và mức ưu tiên %s do người dùng chọn.',
    v_error_count,
    v_valid_count,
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
