-- Per-user notification state (read/dismissed/snoozed ids, schedule-update log, preferences) synced across devices.
-- Notifications themselves are derived client-side; only this small state document is stored.

create table app_private.notification_states (
    user_id uuid primary key references app_private.user_profiles(user_id),
    state jsonb not null,
    updated_at timestamptz not null default clock_timestamp()
);

alter table app_private.notification_states enable row level security;
alter table app_private.notification_states force row level security;
revoke all on app_private.notification_states from public, anon, authenticated;
create policy notification_states_owner on app_private.notification_states to sf_rpc_owner
    using (user_id = app_private.current_uid())
    with check (user_id = app_private.current_uid());
grant select, insert, update on app_private.notification_states to sf_rpc_owner;

create or replace function app_private.rpc_is_read(p_routine text) returns boolean
language sql immutable set search_path = '' as $$
    select p_routine in (
        'search_tasks', 'get_study_plan', 'list_time_windows', 'get_scheduling_context', 'lookup_operation_result',
        'get_workflow_context', 'get_workflow_continuation', 'get_ingestion_source',
        'get_assessment_material', 'search_material_chunks', 'list_questions', 'get_quiz_attempt_context',
        'get_topic_stats', 'get_learning_material', 'list_learning_materials',
        'get_learning_session', 'list_learning_sessions', 'lookup_learning_turn_receipt',
        'search_learning_material_chunks', 'get_learning_planner_context',
        'get_notification_state'
    )
$$;

create function app_private.notification_state_default() returns jsonb
language sql immutable set search_path = '' as $$
    select jsonb_build_object(
        'read_ids', '[]'::jsonb, 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb, 'schedule_updates', '[]'::jsonb,
        'preferences', jsonb_build_object(
            'enabled', true, 'deadline_24h', true, 'deadline_1h', true, 'deadline_due', true,
            'deadline_overdue', true, 'session_reminder', true, 'schedule_updates', true))
$$;

create function app_api.get_notification_state(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'get_notification_state', 'GetNotificationStateArguments');
    v_state jsonb;
begin
    if err is not null then return err; end if;
    select n.state into v_state from app_private.notification_states n where n.user_id = app_private.current_uid();
    return app_private.ok_result(p_request, 'READ', coalesce(v_state, app_private.notification_state_default()));
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$$;

-- Last-write-wins: the client sends its whole state document (sizes are bounded by the contract), so removals
-- such as "mark unread" or "undo dismiss" propagate. Replaying the same body is idempotent.
create function app_api.put_notification_state(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'put_notification_state', 'NotificationStateData');
    uid uuid := app_private.current_uid();
    v_state jsonb := p_request -> 'arguments';
begin
    if err is not null then return err; end if;
    perform app_private.lock_owner(uid, p_request);
    insert into app_private.notification_states(user_id, state, updated_at)
    values (uid, v_state, clock_timestamp())
    on conflict (user_id) do update set state = excluded.state, updated_at = excluded.updated_at;
    return app_private.ok_result(p_request, 'COMMITTED', v_state);
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$$;

alter function app_private.notification_state_default() owner to sf_rpc_owner;
alter function app_api.get_notification_state(jsonb) owner to sf_rpc_owner;
alter function app_api.put_notification_state(jsonb) owner to sf_rpc_owner;
revoke all on function app_private.notification_state_default() from public, anon, authenticated;
revoke all on function app_api.get_notification_state(jsonb), app_api.put_notification_state(jsonb) from public, anon;
grant execute on function app_api.get_notification_state(jsonb), app_api.put_notification_state(jsonb) to authenticated;
