-- F2/F3 QA fixes:
-- 1) Align material byte-size CHECK constraints with 50 MiB (52,428,800 bytes) across F2 & F3.
-- 2) Daily upload quota = 5 materials/day (Asia/Ho_Chi_Minh civil date) across F2 & F3.
-- 3) Allow Chat CREATE_QUIZ & Assessment to use any owned READY material (F2 or F3).

alter table app_private.materials
    drop constraint if exists materials_size_bytes_check,
    add constraint materials_size_bytes_check check (size_bytes between 1 and 52428800),
    drop constraint if exists materials_learning_limits,
    add constraint materials_learning_limits check (
        learning_status is null or (size_bytes <= 52428800 and page_count <= 50)
    );

CREATE OR REPLACE FUNCTION app_api.reserve_learning_material(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    err jsonb := app_private.precheck(p_request, 'reserve_learning_material', 'ReserveLearningMaterialArguments');
    args jsonb := p_request -> 'arguments';
    uid uuid := app_private.current_uid();
    key text := p_request #>> '{execution_context,idempotency_key}';
    fingerprint text := args ->> 'fingerprint';
    receipt app_private.learning_material_receipts;
    material app_private.materials;
    claim_id uuid;
    claim_allowed boolean := coalesce((args ->> 'claim_allowed')::boolean, true);
    conversation uuid;
    snapshot jsonb;
    topic text := coalesce(args ->> 'course_label', 'Tài liệu học tập');
begin
    if err is not null then return err; end if;
    perform app_private.lock_owner(uid, p_request);
    select r.* into receipt from app_private.learning_material_receipts r
    where r.user_id = uid and r.operation = 'upload' and r.idempotency_key = key;
    if found then
        if receipt.fingerprint <> fingerprint then
            return app_private.error_result(p_request, 'IDEMPOTENCY_CONFLICT', 'Upload key was used for a different request.');
        end if;
        if receipt.response is null then
            select m.* into strict material from app_private.materials m
            where m.user_id = uid and m.material_id = receipt.material_id;
            if material.learning_deadline > clock_timestamp() then
                return app_private.error_result(p_request, 'IDEMPOTENCY_CONFLICT', 'Upload is still indexing.', true);
            end if;
            material := app_private.finish_learning_material(material, 'INDEX_TIMEOUT');
            receipt.response := app_private.learning_material_json(material);
        end if;
        return app_private.ok_result(p_request, 'COMMITTED',
            jsonb_build_object('material', receipt.response, 'claim', null, 'replayed', true));
    end if;

    select m.* into material from app_private.materials m
    where m.user_id = uid and m.sha256 = args ->> 'sha256'
    order by m.created_at asc limit 1 for update;
    if found and material.learning_status = 'INDEXING' and material.learning_deadline <= clock_timestamp() then
        material := app_private.finish_learning_material(material, 'INDEX_TIMEOUT');
    end if;
    if material.learning_status in ('UPLOADED','INDEXING','READY') or material.learning_error = 'INVALID_DOCUMENT' then
        snapshot := app_private.learning_material_json(material);
        insert into app_private.learning_material_receipts(user_id, operation, idempotency_key, fingerprint, material_id, response)
        values (uid, 'upload', key, fingerprint, material.material_id, snapshot);
        return app_private.ok_result(p_request, 'COMMITTED',
            jsonb_build_object('material', snapshot, 'claim', null, 'replayed', false));
    end if;
    if material.material_id is null and (
        select count(*) from app_private.materials m
        where m.user_id = uid
          and (m.created_at at time zone 'Asia/Ho_Chi_Minh')::date = (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date
    ) >= 5 then
        return app_private.error_result(p_request, 'TIME_CONFLICT', 'Bạn đã đạt giới hạn tải lên tối đa 5 tài liệu mỗi ngày.');
    end if;

    if not claim_allowed then
        return app_private.error_result(p_request, 'SERVICE_UNAVAILABLE', 'Material index worker is busy.', true);
    end if;
    claim_id := gen_random_uuid();
    if material.material_id is null then
        conversation := gen_random_uuid();
        insert into app_private.conversation_records(user_id, conversation_id) values (uid, conversation);
        insert into app_private.materials(user_id, conversation_id, material_id, filename, mime_type, size_bytes,
            sha256, page_count, char_count, topics, upload_fingerprint, course_label, learning_origin,
            learning_status, learning_claim, learning_deadline)
        values (uid, conversation, gen_random_uuid(), args ->> 'filename', args ->> 'mime_type',
            (args ->> 'byte_size')::integer, args ->> 'sha256', 1, 1, jsonb_build_array(topic),
            fingerprint, args ->> 'course_label', true, 'INDEXING', claim_id, clock_timestamp() + interval '120 seconds')
        returning * into material;
    else
        update app_private.materials m
           set course_label = case when m.learning_status is null then args ->> 'course_label' else m.course_label end,
               learning_status = 'INDEXING', learning_error = null, learning_claim = claim_id,
               learning_deadline = clock_timestamp() + interval '120 seconds'
         where m.user_id = uid and m.material_id = material.material_id returning m.* into material;
    end if;
    insert into app_private.learning_material_receipts(user_id, operation, idempotency_key, fingerprint, material_id, claim)
    values (uid, 'upload', key, fingerprint, material.material_id, claim_id);
    return app_private.ok_result(p_request, 'COMMITTED', jsonb_build_object(
        'material', app_private.learning_material_json(material), 'claim', claim_id, 'replayed', false));
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$function$;

CREATE OR REPLACE FUNCTION app_api.store_assessment_material(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 e jsonb := app_private.precheck(p_request,'store_assessment_material','StoreMaterialArguments');
 a jsonb := p_request->'arguments'; uid uuid := app_private.current_uid();
 r app_private.materials; item jsonb; fingerprint text; chars integer := 0; idx integer := 0;
begin
 if e is not null then return e; end if;
 if a->>'conversation_id' is distinct from p_request#>>'{execution_context,conversation_id}' then
  return app_private.error_result(p_request,'INVALID_PARAMETER','Conversation mismatch.'); end if;
 if jsonb_array_length(a->'topics') <> 1 or (a->>'page_count')::integer > 100
  or (a->>'char_count')::integer > 200000 then
  return app_private.error_result(p_request,'INVALID_PARAMETER','B2 supports one topic, 100 pages and 200000 characters.'); end if;
 for item in select value from jsonb_array_elements(a->'chunks') loop
  if item->>'user_id' is distinct from uid::text or item->>'material_id' is distinct from a->>'material_id'
   or not (a->'topics' ? (item->>'topic')) or (item->>'page')::integer > (a->>'page_count')::integer
   or (item->>'chunk_index')::integer <> idx then
   return app_private.error_result(p_request,'INVALID_PARAMETER','Chunk provenance mismatch.'); end if;
  chars := chars + length(item->>'text'); idx := idx + 1;
 end loop;
 if chars <> (a->>'char_count')::integer or
  (select count(distinct value->>'chunk_id') from jsonb_array_elements(a->'chunks')) <> idx then
  return app_private.error_result(p_request,'INVALID_PARAMETER','Chunk counts or identifiers mismatch.'); end if;
 fingerprint := encode(extensions.digest(convert_to(app_private.canonical_json((a-'chunks') ||
  jsonb_build_object('chunks',(select jsonb_agg(value-'created_at' order by ord)
  from jsonb_array_elements(a->'chunks') with ordinality as c(value,ord)))),'UTF8'),'sha256'),'hex');
 begin
  perform app_private.lock_owner(uid,p_request);
  select * into r from app_private.materials where material_id=(a->>'material_id')::uuid and user_id=uid;
  if found then
   if r.upload_fingerprint <> fingerprint then
    return app_private.error_result(p_request,'IDEMPOTENCY_CONFLICT','Upload key was used for different content.'); end if;
   return app_private.ok_result(p_request,'READ',app_private.material_detail(r));
  end if;
  if not exists (select 1 from app_private.materials m where m.user_id = uid and m.sha256 = a->>'sha256') and (
      select count(*) from app_private.materials m
      where m.user_id = uid
        and (m.created_at at time zone 'Asia/Ho_Chi_Minh')::date = (clock_timestamp() at time zone 'Asia/Ho_Chi_Minh')::date
  ) >= 5 then
   return app_private.error_result(p_request,'TIME_CONFLICT','Bạn đã đạt giới hạn tải lên tối đa 5 tài liệu mỗi ngày.');
  end if;
  insert into app_private.conversation_records(user_id,conversation_id) values(uid,(a->>'conversation_id')::uuid) on conflict do nothing;
  insert into app_private.materials(material_id,user_id,conversation_id,filename,mime_type,size_bytes,sha256,
   page_count,char_count,topics,upload_fingerprint)
  values((a->>'material_id')::uuid,uid,(a->>'conversation_id')::uuid,a->>'filename',a->>'mime_type',
   (a->>'size_bytes')::integer,a->>'sha256',(a->>'page_count')::integer,(a->>'char_count')::integer,a->'topics',fingerprint)
  returning * into r;
  insert into app_private.material_chunks(chunk_id,material_id,user_id,page,topic,chunk_index,text,created_at)
  select (c->>'chunk_id')::uuid,r.material_id,uid,(c->>'page')::integer,c->>'topic',(c->>'chunk_index')::integer,
   c->>'text',(c->>'created_at')::timestamptz from jsonb_array_elements(a->'chunks') c;
  update app_private.materials set status='READY',updated_at=clock_timestamp() where material_id=r.material_id returning * into r;
  return app_private.ok_result(p_request,'COMMITTED',app_private.material_detail(r));
 exception when others then return app_private.failure(p_request,sqlstate); end;
end $function$;

CREATE OR REPLACE FUNCTION app_api.get_assessment_material(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare e jsonb := app_private.precheck(p_request,'get_assessment_material','MaterialLookupArguments');
 a jsonb := p_request->'arguments'; r app_private.materials;
begin
 if e is not null then return e; end if;
 select * into r from app_private.materials where material_id=(a->>'material_id')::uuid
  and user_id=app_private.current_uid()
  and (conversation_id=(a->>'conversation_id')::uuid or status='READY')
  and (not learning_origin or status='READY');
 if not found then return app_private.error_result(p_request,'ENTITY_NOT_FOUND','Material not found.'); end if;
 return app_private.ok_result(p_request,'READ',app_private.material_detail(r));
end $function$;

CREATE OR REPLACE FUNCTION app_api.create_question_drafts(p_request jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
    v_error jsonb := app_private.precheck(p_request, 'create_question_drafts', 'CreateQuestionDraftsArguments');
    v_uid uuid;
    v_key text := p_request #>> '{execution_context,idempotency_key}';
    v_conv uuid := (p_request #>> '{execution_context,conversation_id}')::uuid;
    v_args jsonb := p_request -> 'arguments';
    v_material_id uuid;
    v_action_id uuid;
    v_fp_input jsonb;
    v_fp text;
    v_reply jsonb;
    v_material app_private.materials;
    v_draft jsonb;
    v_opt_ids text[];
    v_distinct_opts int;
    v_opt_count int;
    v_chunk_count int;
    v_qid uuid;
    v_chunk_id uuid;
    v_idx int;
    v_src_idx int;
    v_qids jsonb := '[]'::jsonb;
    v_items jsonb := '[]'::jsonb;
    v_source_chunks jsonb := '[]'::jsonb;
    v_action app_private.pending_actions;
    v_pres jsonb;
    v_result jsonb;
begin
    if v_error is not null then
        return v_error;
    end if;
    v_uid := app_private.current_uid();
    if v_key is null or v_conv is null then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'An idempotency key and conversation are required.');
    end if;
    if v_args ->> 'conversation_id' is distinct from v_conv::text then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Conversation does not match execution_context.');
    end if;
    v_material_id := (v_args ->> 'material_id')::uuid;
    if v_args ? 'generation_params' then
        v_fp_input := jsonb_build_object(
            'conversation_id', v_args -> 'conversation_id',
            'material_id', v_args -> 'material_id',
            'generation_params', v_args -> 'generation_params'
        );
    else
        v_fp_input := v_args;
    end if;
    v_fp := app_private.domain_fingerprint(v_uid, 'create_question_drafts', v_fp_input);
    begin
        v_reply := app_private.idempotent_reply(p_request, v_uid, 'create_question_drafts', v_key, v_fp);
        if v_reply is not null then
            return v_reply;
        end if;
        perform app_private.lock_owner(v_uid, p_request);
        v_reply := app_private.idempotent_reply(p_request, v_uid, 'create_question_drafts', v_key, v_fp);
        if v_reply is not null then
            return v_reply;
        end if;

        select * into v_material from app_private.materials
        where material_id = v_material_id and user_id = v_uid and status = 'READY';
        if not found then
            return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Material not found.');
        end if;

        if exists (
            select 1 from app_private.pending_actions x
            where x.user_id = v_uid and x.conversation_id = v_conv
              and x.state in ('AWAITING_CLARIFICATION', 'AWAITING_CONFIRMATION', 'AWAITING_APPROVAL')
        ) then
            return app_private.error_result(p_request, 'ACTION_REVIEW_REQUIRED',
                'The conversation already has an awaiting action; review or cancel it first.');
        end if;

        for v_draft in select value from jsonb_array_elements(v_args -> 'drafts') loop
            if v_draft ->> 'user_id' is distinct from v_uid::text
               or v_draft ->> 'conversation_id' is distinct from v_conv::text
               or v_draft ->> 'material_id' is distinct from v_material_id::text
               or v_draft ->> 'status' is distinct from 'DRAFT'
               or (v_draft ->> 'version')::bigint is distinct from 1
               or (v_draft -> 'verified_at') is distinct from 'null'::jsonb then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'Draft metadata must match owner, conversation, material, and initial DRAFT state.');
            end if;
            if not (v_material.topics ? (v_draft ->> 'topic')) then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'Draft topic does not belong to the material.');
            end if;

            select array_agg(o ->> 'option_id' order by ord), count(distinct o ->> 'option_id'), count(*)
            into v_opt_ids, v_distinct_opts, v_opt_count
            from jsonb_array_elements(v_draft -> 'options') with ordinality as x(o, ord);
            if v_opt_count is null or v_opt_count not between 2 and 6 or v_distinct_opts <> v_opt_count then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'Question options must have 2 to 6 unique option_ids.');
            end if;
            if not ((v_draft ->> 'answer_key') = any(v_opt_ids)) then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'answer_key must match one of the question options.');
            end if;
            if v_draft ->> 'question_type' = 'TRUE_FALSE'
               and (v_opt_count <> 2 or not (v_opt_ids @> array['TRUE', 'FALSE'] and array['TRUE', 'FALSE'] @> v_opt_ids)) then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'TRUE_FALSE question must have exact option_ids TRUE and FALSE.');
            end if;

            select count(distinct c.chunk_id) into v_chunk_count
            from jsonb_array_elements_text(v_draft -> 'source_chunk_ids') s(cid)
            join app_private.material_chunks c
              on c.user_id = v_uid and c.material_id = v_material_id
             and c.chunk_id = s.cid::uuid and c.profile = 'assessment' and c.topic = v_draft ->> 'topic';
            if v_chunk_count <> jsonb_array_length(v_draft -> 'source_chunk_ids') then
                return app_private.error_result(p_request, 'INVALID_PARAMETER',
                    'Question source_chunk_ids must reference chunks of the target material and topic.');
            end if;
        end loop;

        v_action_id := coalesce((v_args ->> 'action_id')::uuid, extensions.gen_random_uuid());
        if exists (select 1 from app_private.pending_actions where user_id = v_uid and action_id = v_action_id) then
            return app_private.error_result(p_request, 'STALE_ENTITY_VERSION', 'The action already exists.');
        end if;

        for v_draft, v_idx in select value, ordinality - 1 from jsonb_array_elements(v_args -> 'drafts') with ordinality loop
            v_qid := (v_draft ->> 'question_id')::uuid;
            insert into app_private.question_drafts (
                question_id, user_id, conversation_id, material_id, assessment_version, version, topic,
                question_type, stem, options, answer_key, explanation, source_chunk_ids, status, model,
                prompt_version, verified_at
            ) values (
                v_qid, v_uid, v_conv, v_material_id, '1.0.0', 1, v_draft ->> 'topic',
                v_draft ->> 'question_type', v_draft ->> 'stem', v_draft -> 'options', v_draft ->> 'answer_key',
                v_draft ->> 'explanation', v_draft -> 'source_chunk_ids', 'DRAFT', v_draft ->> 'model',
                v_draft ->> 'prompt_version', null
            );
            for v_chunk_id, v_src_idx in
                select value::uuid, ordinality - 1 from jsonb_array_elements_text(v_draft -> 'source_chunk_ids') with ordinality
            loop
                insert into app_private.question_draft_sources (question_id, chunk_id, user_id, material_id, source_order)
                values (v_qid, v_chunk_id, v_uid, v_material_id, v_src_idx);
            end loop;
            v_qids := v_qids || jsonb_build_array(v_qid);
        end loop;

        insert into app_private.pending_actions (
            action_id, user_id, conversation_id, version, intent, state, requires_review, candidate_id,
            proposal_id, draft_arguments, missing_fields, ambiguities, depends_on_action_id
        ) values (
            v_action_id, v_uid, v_conv, 1, 'VERIFY_QUESTION_DRAFTS', 'AWAITING_APPROVAL', false, null,
            null, jsonb_build_object('material_id', v_material_id, 'question_ids', v_qids),
            '[]'::jsonb, '[]'::jsonb, null
        ) returning * into v_action;

        for v_qid, v_idx in select value::uuid, ordinality - 1 from jsonb_array_elements_text(v_qids) with ordinality loop
            insert into app_private.question_draft_batch_items (user_id, action_id, question_id, item_order)
            values (v_uid, v_action.action_id, v_qid, v_idx);
        end loop;

        select coalesce(jsonb_agg(app_private.question_json(q) order by bi.item_order), '[]'::jsonb)
        into v_items
        from app_private.question_draft_batch_items bi
        join app_private.question_drafts q on q.user_id = bi.user_id and q.question_id = bi.question_id
        where bi.user_id = v_uid and bi.action_id = v_action.action_id;

        v_source_chunks := app_private.question_batch_source_chunks(v_uid, v_action.action_id);
        v_pres := jsonb_build_object(
            'kind', 'ACTION_PRESENTATION',
            'pending_action', app_private.pending_json(v_action),
            'candidate', null,
            'proposal', null,
            'normalized_command', null,
            'effective_policy', null,
            'schedule_confirmation', null,
            'question_drafts', jsonb_build_object('items', v_items, 'source_chunks', v_source_chunks)
        );
        v_error := app_private.store_presentation(p_request, v_uid, v_action, v_pres);
        if v_error is not null then
            raise exception using errcode = 'P0001', message = v_error #>> '{error,code}';
        end if;

        v_result := app_private.ok_result(p_request, 'DRAFTED', jsonb_build_object('items', v_items, 'source_chunks', v_source_chunks));
        insert into app_private.idempotency_records
            (user_id, operation, idempotency_key, request_fingerprint, state, result_reference_or_response, expires_at)
        values (v_uid, 'create_question_drafts', v_key, v_fp, 'COMPLETED', v_result, clock_timestamp() + interval '7 days');
        return v_result;
    exception
        when sqlstate 'P0001' then
            return app_private.error_result(p_request,
                case when sqlerrm in ('ENTITY_NOT_FOUND', 'STALE_ENTITY_VERSION') then sqlerrm else 'INVALID_PARAMETER' end,
                'Unable to store question drafts batch.');
        when others then
            return app_private.failure(p_request, sqlstate);
    end;
end $function$;
