-- Ensure upgraded databases have NotificationStateGetArguments and NotificationStatePutArguments
-- in app_private.contract_defs() (clean installs already have them from 202611260002).
alter function app_private.contract_defs() rename to contract_defs_pre_notif_state_fix;

create function app_private.contract_defs() returns jsonb
language sql immutable set search_path = '' as $fn$
select app_private.contract_defs_pre_notif_state_fix() || $json${
  "GetNotificationStateArguments": {
    "type": "object",
    "properties": {},
    "additionalProperties": false
  },
  "NotificationStateData": {
    "type": "object",
    "properties": {
      "read_ids": { "type": "array", "items": { "type": "string" } },
      "dismissed_ids": { "type": "array", "items": { "type": "string" } },
      "snoozed": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "until_ms": { "type": "integer" }
          },
          "required": ["id", "until_ms"],
          "additionalProperties": false
        }
      },
      "schedule_updates": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "title": { "type": "string" },
            "subject": { "type": "string" },
            "detail": { "type": "string" },
            "timestamp_ms": { "type": "integer" }
          },
          "required": ["id", "title", "subject", "detail", "timestamp_ms"],
          "additionalProperties": false
        }
      },
      "preferences": {
        "type": "object",
        "properties": {
          "enabled": { "type": "boolean" },
          "deadline_24h": { "type": "boolean" },
          "deadline_1h": { "type": "boolean" },
          "deadline_due": { "type": "boolean" },
          "deadline_overdue": { "type": "boolean" },
          "session_reminder": { "type": "boolean" },
          "schedule_updates": { "type": "boolean" },
          "email": {
            "type": "object",
            "properties": {
              "enabled": { "type": "boolean" },
              "deadline_24h": { "type": "boolean" },
              "deadline_1h": { "type": "boolean" }
            },
            "required": ["enabled", "deadline_24h", "deadline_1h"],
            "additionalProperties": false
          }
        },
        "required": [
          "enabled", "deadline_24h", "deadline_1h", "deadline_due",
          "deadline_overdue", "session_reminder", "schedule_updates", "email"
        ],
        "additionalProperties": false
      }
    },
    "required": ["read_ids", "dismissed_ids", "snoozed", "schedule_updates", "preferences"],
    "additionalProperties": false
  },
  "NotificationState": {
    "type": "object",
    "properties": {
      "read_ids": { "type": "array", "items": { "type": "string" } },
      "dismissed_ids": { "type": "array", "items": { "type": "string" } },
      "snoozed": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "until_ms": { "type": "integer" }
          },
          "required": ["id", "until_ms"],
          "additionalProperties": false
        }
      },
      "schedule_updates": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "id": { "type": "string" },
            "title": { "type": "string" },
            "subject": { "type": "string" },
            "detail": { "type": "string" },
            "timestamp_ms": { "type": "integer" }
          },
          "required": ["id", "title", "subject", "detail", "timestamp_ms"],
          "additionalProperties": false
        }
      },
      "preferences": {
        "type": "object",
        "properties": {
          "enabled": { "type": "boolean" },
          "deadline_24h": { "type": "boolean" },
          "deadline_1h": { "type": "boolean" },
          "deadline_due": { "type": "boolean" },
          "deadline_overdue": { "type": "boolean" },
          "session_reminder": { "type": "boolean" },
          "schedule_updates": { "type": "boolean" },
          "email": {
            "type": "object",
            "properties": {
              "enabled": { "type": "boolean" },
              "deadline_24h": { "type": "boolean" },
              "deadline_1h": { "type": "boolean" }
            },
            "required": ["enabled", "deadline_24h", "deadline_1h"],
            "additionalProperties": false
          }
        },
        "required": [
          "enabled", "deadline_24h", "deadline_1h", "deadline_due",
          "deadline_overdue", "session_reminder", "schedule_updates", "email"
        ],
        "additionalProperties": false
      }
    },
    "required": ["read_ids", "dismissed_ids", "snoozed", "schedule_updates", "preferences"],
    "additionalProperties": false
  }
}$json$::jsonb
$fn$;

alter function app_private.contract_defs() owner to sf_rpc_owner;
revoke all on function app_private.contract_defs() from public, anon, authenticated;
