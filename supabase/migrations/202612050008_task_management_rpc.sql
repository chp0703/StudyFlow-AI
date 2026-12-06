-- Confirmed academic task editing and explicit lifecycle transitions.

create table app_private.task_update_receipts (
    user_id uuid not null references app_private.user_profiles(user_id),
    idempotency_key text not null check (idempotency_key ~ '^[A-Za-z0-9._:-]{16,128}$'),
    fingerprint text not null check (fingerprint ~ '^[0-9a-f]{64}$'),
    task_id uuid not null,
    response jsonb not null,
    created_at timestamptz not null default clock_timestamp(),
    primary key (user_id, idempotency_key)
);

alter table app_private.task_update_receipts enable row level security;
alter table app_private.task_update_receipts force row level security;
revoke all on app_private.task_update_receipts from public, anon, authenticated;
create policy task_update_receipts_owner on app_private.task_update_receipts to sf_rpc_owner
    using (user_id = app_private.current_uid()) with check (user_id = app_private.current_uid());
grant select, insert on app_private.task_update_receipts to sf_rpc_owner;
grant select, update on app_private.academic_tasks to sf_rpc_owner;
create policy academic_tasks_owner_update on app_private.academic_tasks for update to sf_rpc_owner
    using (user_id = app_private.current_uid()) with check (user_id = app_private.current_uid());
grant select, update on app_private.user_profiles to sf_rpc_owner;
grant select on app_private.study_blocks to sf_rpc_owner;
grant select, update on app_private.plan_proposals to sf_rpc_owner;

create or replace function app_api.update_task(p_request jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
    err jsonb := app_private.precheck(p_request, 'update_task', 'UpdateTaskArguments');
    args jsonb := p_request -> 'arguments';
    patch jsonb := p_request #> '{arguments,patch}';
    uid uuid := app_private.current_uid();
    key text := p_request #>> '{execution_context,idempotency_key}';
    v_task_id uuid;
    v_expected bigint;
    v_fingerprint text := args ->> 'fingerprint';
    receipt app_private.task_update_receipts;
    old_task app_private.academic_tasks;
    new_task app_private.academic_tasks;
    v_title text;
    v_description text;
    v_start timestamptz;
    v_deadline timestamptz;
    v_precision text;
    v_date date;
    v_estimated bigint;
    v_remaining bigint;
    v_priority numeric;
    v_color text;
    v_status text;
    v_completed bigint;
    v_revision bigint;
    v_scheduling_changed boolean;
    v_conflicts jsonb;
    v_data jsonb;
begin
    if err is not null then return err; end if;
    if key is null or key !~ '^[A-Za-z0-9._:-]{16,128}$' then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Cần Idempotency-Key hợp lệ để cập nhật công việc.');
    end if;
    v_task_id := (args ->> 'task_id')::uuid;
    v_expected := (args ->> 'expected_version')::bigint;
    perform app_private.lock_owner(uid, p_request);

    select r.* into receipt from app_private.task_update_receipts r
    where r.user_id = uid and r.idempotency_key = key;
    if found then
        if receipt.fingerprint <> v_fingerprint then
            return app_private.error_result(p_request, 'IDEMPOTENCY_CONFLICT', 'Khóa yêu cầu đã được dùng cho nội dung khác.');
        end if;
        return app_private.ok_result(p_request, 'COMMITTED', receipt.response || jsonb_build_object('replayed', true));
    end if;

    select t.* into old_task from app_private.academic_tasks t
    where t.user_id = uid and t.task_id = v_task_id for update;
    if not found then
        return app_private.error_result(p_request, 'ENTITY_NOT_FOUND', 'Không tìm thấy công việc.');
    end if;
    if old_task.version <> v_expected then
        return app_private.error_result(p_request, 'STALE_ENTITY_VERSION', 'Công việc đã thay đổi. Hãy tải lại trước khi lưu.');
    end if;
    if old_task.status = 'CANCELLED' then
        return app_private.error_result(p_request, 'UNSUPPORTED_OPERATION', 'Không thể sửa hoặc mở lại công việc đã hủy.');
    end if;

    v_title := case when patch ? 'title' then patch ->> 'title' else old_task.title end;
    v_description := case when patch ? 'description' then patch ->> 'description' else old_task.description end;
    v_start := case when patch ? 'start_at' then (patch ->> 'start_at')::timestamptz else old_task.start_at end;
    v_deadline := case when patch ? 'deadline_at' then (patch ->> 'deadline_at')::timestamptz else old_task.deadline_at end;
    v_precision := coalesce(patch ->> 'deadline_precision', old_task.deadline_precision);
    v_date := case when patch ? 'deadline_date' then (patch ->> 'deadline_date')::date else old_task.deadline_date end;
    v_estimated := case when patch ? 'estimated_minutes' then (patch ->> 'estimated_minutes')::bigint else old_task.estimated_minutes end;
    v_priority := case when patch ? 'priority' then (patch ->> 'priority')::numeric else old_task.priority end;
    v_color := coalesce(patch ->> 'color', old_task.color);
    v_status := coalesce(patch ->> 'status', old_task.status);

    if v_start > v_deadline then
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Thời gian bắt đầu phải không muộn hơn deadline.');
    end if;
    if v_precision = 'DATE' then
        if v_date is null or v_deadline is distinct from ((v_date + 1)::timestamp at time zone 'Asia/Ho_Chi_Minh') then
            return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Deadline theo ngày phải dùng đúng mốc 00:00 ngày kế tiếp tại Asia/Ho_Chi_Minh.');
        end if;
    elsif v_precision = 'DATETIME' then
        if v_date is not null then
            return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Deadline có giờ không được chứa deadline_date.');
        end if;
    else
        return app_private.error_result(p_request, 'INVALID_PARAMETER', 'deadline_precision không hợp lệ.');
    end if;

    if v_status = 'COMPLETED' then
        v_remaining := 0;
    elsif old_task.status = 'COMPLETED' then
        -- Reopening means the completion was reversed; restore the full current estimate.
        v_remaining := v_estimated;
    else
        v_completed := old_task.estimated_minutes - old_task.remaining_minutes;
        if v_estimated <= v_completed then
            return app_private.error_result(p_request, 'INVALID_PARAMETER', 'Thời lượng mới phải lớn hơn phần công việc đã hoàn thành.');
        end if;
        v_remaining := v_estimated - v_completed;
    end if;

    v_scheduling_changed := v_start is distinct from old_task.start_at
        or v_deadline is distinct from old_task.deadline_at
        or v_estimated is distinct from old_task.estimated_minutes
        or v_priority is distinct from old_task.priority
        or v_status is distinct from old_task.status;

    update app_private.academic_tasks set
        title = v_title, description = v_description, start_at = v_start,
        available_from_at = v_start, deadline_at = v_deadline,
        deadline_precision = v_precision, deadline_date = v_date,
        deadline_timezone = 'Asia/Ho_Chi_Minh', estimated_minutes = v_estimated,
        remaining_minutes = v_remaining, priority = v_priority, color = v_color,
        status = v_status, version = version + 1, updated_at = clock_timestamp()
    where user_id = uid and task_id = v_task_id returning * into new_task;

    if v_scheduling_changed then
        update app_private.user_profiles set schedule_revision = schedule_revision + 1,
            updated_at = clock_timestamp() where user_id = uid returning schedule_revision into v_revision;
        update app_private.plan_proposals set status = 'STALE', updated_at = clock_timestamp()
        where user_id = uid and status = 'PROPOSED';
    else
        select schedule_revision into v_revision from app_private.user_profiles where user_id = uid;
    end if;

    select coalesce(jsonb_agg(app_private.block_json(b) order by b.start_at, b.block_id), '[]'::jsonb)
      into v_conflicts
      from app_private.study_blocks b
      join app_private.user_profiles u on u.user_id = uid and u.current_plan_id = b.plan_id
     where b.user_id = uid and b.task_id = v_task_id
       and (b.start_at < v_start or b.end_at > v_deadline);

    v_data := jsonb_build_object('task', app_private.task_json(new_task),
        'schedule_revision', v_revision, 'schedule_conflicts', v_conflicts, 'replayed', false);
    insert into app_private.task_update_receipts(user_id, idempotency_key, fingerprint, task_id, response)
    values (uid, key, v_fingerprint, v_task_id, v_data);
    return app_private.ok_result(p_request, 'COMMITTED', v_data);
exception when others then
    return app_private.failure(p_request, sqlstate);
end
$$;

alter function app_api.update_task(jsonb) owner to sf_rpc_owner;
revoke all on function app_api.update_task(jsonb) from public, anon;
grant execute on function app_api.update_task(jsonb) to authenticated;
