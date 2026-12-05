-- delete_task (202612030002) soft-cancels with SELECT ... FOR UPDATE + UPDATE, but the RPC boundary
-- (202611050011) gave sf_rpc_owner only SELECT/INSERT on academic_tasks and no UPDATE policy, so every
-- delete raised 42501 inside the wrapper and surfaced as INTERNAL_ERROR (HTTP 500).
-- Grant only the columns delete_task writes; the BEFORE UPDATE trigger maintains updated_at.
grant update (status, remaining_minutes, version, updated_at) on app_private.academic_tasks to sf_rpc_owner;

create policy academic_tasks_owner_update on app_private.academic_tasks for update to sf_rpc_owner
    using (user_id = app_private.current_uid())
    with check (user_id = app_private.current_uid());
