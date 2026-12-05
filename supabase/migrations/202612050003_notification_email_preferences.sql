-- Extend the approved notification contract without breaking databases that already applied the previous contract bundle.
-- The generated snapshot is updated for clean installs; this wrapper overlays the additive definition on existing installs.
alter function app_private.contract_defs() rename to contract_defs_pre_email_reminders;

create function app_private.contract_defs() returns jsonb
language sql immutable set search_path = '' as $fn$
select jsonb_set(
    app_private.contract_defs_pre_email_reminders(),
    '{NotificationPreferences}',
    $json${"type":"object","properties":{"enabled":{"type":"boolean"},"deadline_24h":{"type":"boolean"},"deadline_1h":{"type":"boolean"},"deadline_due":{"type":"boolean"},"deadline_overdue":{"type":"boolean"},"session_reminder":{"type":"boolean"},"schedule_updates":{"type":"boolean"},"email":{"type":"object","properties":{"enabled":{"type":"boolean"},"deadline_24h":{"type":"boolean"},"deadline_1h":{"type":"boolean"}},"required":["enabled","deadline_24h","deadline_1h"],"additionalProperties":false}},"required":["enabled","deadline_24h","deadline_1h","deadline_due","deadline_overdue","session_reminder","schedule_updates","email"],"additionalProperties":false}$json$::jsonb,
    true
)
$fn$;

-- Rebind validation to the wrapped contract function; dependencies retain the renamed function OID.
create or replace function app_private.matches_contract(p_def text, p_value jsonb) returns boolean
language plpgsql immutable set search_path = '' as $fn$
begin
    if not (app_private.contract_defs() ? p_def) then
        return false;
    end if;
    return extensions.jsonb_matches_schema(
        jsonb_build_object('$ref', '#/$defs/' || p_def, '$defs', app_private.contract_defs())::json,
        p_value);
end $fn$;

create or replace function app_private.contract_schema_digest() returns text
language sql immutable set search_path = '' as $fn$
select '6168fadcb60b555e0a6e00b35c4f629b34a4b2fda7fcab24067df5b04a8e5997'
$fn$;

create or replace function app_private.notification_state_default() returns jsonb
language sql immutable set search_path = '' as $fn$
    select jsonb_build_object(
        'read_ids', '[]'::jsonb, 'dismissed_ids', '[]'::jsonb, 'snoozed', '[]'::jsonb, 'schedule_updates', '[]'::jsonb,
        'preferences', jsonb_build_object(
            'enabled', true, 'deadline_24h', true, 'deadline_1h', true, 'deadline_due', true,
            'deadline_overdue', true, 'session_reminder', true, 'schedule_updates', true,
            'email', jsonb_build_object('enabled', false, 'deadline_24h', true, 'deadline_1h', true)))
$fn$;

-- Existing users keep their in-app settings; email reminders are opt-in for everyone.
update app_private.notification_states
set state = jsonb_set(
        state,
        '{preferences}',
        (state -> 'preferences') || jsonb_build_object(
            'email', jsonb_build_object('enabled', false, 'deadline_24h', true, 'deadline_1h', true)),
        true),
    updated_at = clock_timestamp()
where jsonb_typeof(state -> 'preferences') = 'object'
  and not ((state -> 'preferences') ? 'email');

alter function app_private.contract_defs_pre_email_reminders() owner to sf_rpc_owner;
alter function app_private.contract_defs() owner to sf_rpc_owner;
alter function app_private.matches_contract(text, jsonb) owner to sf_rpc_owner;
alter function app_private.contract_schema_digest() owner to sf_rpc_owner;
alter function app_private.notification_state_default() owner to sf_rpc_owner;
revoke all on function app_private.contract_defs_pre_email_reminders(), app_private.contract_defs(),
    app_private.contract_schema_digest(), app_private.notification_state_default()
    from public, anon, authenticated;
