-- F1 QA fix (F1-FIX-11): user-confirmed soft-cancel (CANCELLED) for AcademicTask via DELETE /v1/tasks/{task_id}.

create table app_private.task_delete_receipts (
    user_id uuid not null references app_private.user_profiles(user_id),
    idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$'),
    fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
    task_id uuid not null,
    response jsonb not null,
    created_at timestamptz not null default clock_timestamp(),
    primary key (user_id, idempotency_key)
);

alter table app_private.task_delete_receipts enable row level security;
alter table app_private.task_delete_receipts force row level security;
revoke all on app_private.task_delete_receipts from public, anon, authenticated;
create policy task_delete_receipts_owner on app_private.task_delete_receipts to sf_rpc_owner
    using (user_id = app_private.current_uid())
    with check (user_id = app_private.current_uid());

grant select, insert on app_private.task_delete_receipts to sf_rpc_owner;

create function app_api.delete_task(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'delete_task', 'DeleteTaskArguments');
    args jsonb := p_request -> 'arguments';
    uid uuid := app_private.current_uid();
    key text := p_request #>> '{execution_context,idempotency_key}';
    v_task_id uuid;
    v_fingerprint text := args ->> 'fingerprint';
    receipt app_private.task_delete_receipts;
    v_task app_private.academic_tasks;
    v_data jsonb;
begin
    if err is not null then return err; end if;
    if key is null or key !~ '^[A-Za-z0-9._:-]{16,128}$' then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Cần Idempotency-Key hợp lệ để xóa công việc.');
    end if;

    v_task_id := (args ->> 'task_id')::uuid;
    perform app_private.lock_owner(uid, p_request);

    select r.* into receipt from app_private.task_delete_receipts r
    where r.user_id = uid and r.idempotency_key = key;
    if found then
        if receipt.fingerprint <> v_fingerprint then
            return app_private.error_result(p_request, 'IDEMPOTENCY_CONFLICT', 'Khóa yêu cầu đã được dùng cho công việc khác.');
        end if;
        return app_private.ok_result(p_request, 'COMMITTED', receipt.response || jsonb_build_object('replayed', true));
    end if;

    select t.* into v_task from app_private.academic_tasks t
    where t.user_id = uid and t.task_id = v_task_id
    for update;
    if not found then
        return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Không tìm thấy công việc.');
    end if;

    if v_task.status <> 'CANCELLED' then
        update app_private.academic_tasks
           set status = 'CANCELLED',
               remaining_minutes = 0,
               version = version + 1,
               updated_at = clock_timestamp()
         where user_id = uid and task_id = v_task_id
        returning * into v_task;
    end if;

    v_data := jsonb_build_object(
        'task_id', v_task.task_id,
        'deleted', true,
        'task', app_private.task_json(v_task)
    );
    insert into app_private.task_delete_receipts(user_id, idempotency_key, fingerprint, task_id, response)
    values (uid, key, v_fingerprint, v_task_id, v_data);

    return app_private.ok_result(p_request, 'COMMITTED', v_data);
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$$;

alter function app_api.delete_task(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.delete_task(jsonb) from public, anon;
grant execute on function app_api.delete_task(jsonb) to authenticated;
