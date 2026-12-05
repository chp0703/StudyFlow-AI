-- list_learning_sessions (202612030001) passed the subquery row `s` (an anonymous record) to
-- learning_session_json(app_private.learning_session), which Postgres cannot resolve, so every call
-- failed with 42883 -> INTERNAL_ERROR (HTTP 500) and session recovery never worked.
-- Carry the typed table row through the subquery instead. Owner and grants are kept by OR REPLACE.
create or replace function app_api.list_learning_sessions(p_request jsonb) returns jsonb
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
        jsonb_agg(app_private.learning_session_json(s.sess) order by s.created_at desc, s.session_id desc),
        '[]'::jsonb
    )
    into v_items
    from (
        select ls as sess, ls.created_at, ls.session_id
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
