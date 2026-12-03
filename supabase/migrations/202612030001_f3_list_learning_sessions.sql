-- F3 QA fix (F3-M-KHANG-05b): server-side listing of active/recent learning sessions for cross-browser recovery.

create or replace function app_private.rpc_is_read(p_routine text) returns boolean
language sql immutable set search_path = '' as $$
    select p_routine in (
        'search_tasks', 'get_study_plan', 'list_time_windows', 'get_scheduling_context', 'lookup_operation_result',
        'get_workflow_context', 'get_workflow_continuation', 'get_ingestion_source',
        'get_assessment_material', 'search_material_chunks', 'list_questions', 'get_quiz_attempt_context',
        'get_topic_stats', 'get_learning_material', 'list_learning_materials',
        'get_learning_session', 'list_learning_sessions', 'lookup_learning_turn_receipt',
        'search_learning_material_chunks', 'get_learning_planner_context'
    )
$$;

create index if not exists ix_learning_session_owner_created
    on app_private.learning_session (user_id, created_at desc, session_id desc);

create function app_api.list_learning_sessions(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'list_learning_sessions', 'ListLearningSessionsArguments');
    args jsonb := p_request -> 'arguments';
    uid uuid := app_private.current_uid();
    v_statuses text[];
    v_limit integer;
    v_items jsonb;
begin
    if err is not null then return err; end if;

    select coalesce(array_agg(x), '{}'::text[])
    into v_statuses
    from jsonb_array_elements_text(args -> 'status_filter') as x;
    v_limit := (args ->> 'limit')::integer;

    select coalesce(
        jsonb_agg(app_private.learning_session_json(s) order by s.created_at desc, s.session_id desc),
        '[]'::jsonb
    )
    into v_items
    from (
        select ls.*
        from app_private.learning_session ls
        where ls.user_id = uid
          and ls.expires_at > clock_timestamp()
          and (cardinality(v_statuses) = 0 or ls.status = any(v_statuses))
        order by ls.created_at desc, ls.session_id desc
        limit v_limit
    ) s;

    return app_private.ok_result(p_request, 'READ', jsonb_build_object('items', v_items));
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$$;

alter function app_api.list_learning_sessions(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.list_learning_sessions(jsonb) from public, anon;
grant execute on function app_api.list_learning_sessions(jsonb) to authenticated;
