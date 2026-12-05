import type { ApiNotificationState } from "../../api/types.ts"
import { DEFAULT_NOTIFICATION_PREFERENCES } from "./notificationStorage.ts"
import type {
  NotificationPersistedState,
  NotificationPreferences,
} from "./types.ts"

// Limits mirror the NotificationStateData contract; the server rejects anything larger.
const MAX_IDS = 200
const MAX_UPDATES = 20
const MAX_ID_LENGTH = 128

function ids(record: Record<string, unknown>): string[] {
  return Object.keys(record)
    .filter((id) => id.length > 0 && id.length <= MAX_ID_LENGTH)
    .slice(-MAX_IDS)
}

export function toApiState(
  state: NotificationPersistedState,
  prefs: NotificationPreferences,
): ApiNotificationState {
  return {
    read_ids: ids(state.readIds),
    dismissed_ids: ids(state.dismissedIds),
    snoozed: ids(state.snoozedUntil).map((id) => ({
      id,
      until_ms: Math.max(0, Math.floor(state.snoozedUntil[id])),
    })),
    schedule_updates: state.scheduleUpdates
      .filter((item) => item.id.length > 0 && item.id.length <= MAX_ID_LENGTH)
      .slice(0, MAX_UPDATES)
      .map((item) => ({
        id: item.id,
        title: item.title.slice(0, 200) || "Lịch đã cập nhật",
        subject: item.subject.slice(0, 200),
        detail: item.detail.slice(0, 500),
        timestamp_ms: Math.max(0, Math.floor(item.timestampMs)),
      })),
    preferences: {
      enabled: prefs.enabled,
      deadline_24h: prefs.deadline24h,
      deadline_1h: prefs.deadline1h,
      deadline_due: prefs.deadlineDue,
      deadline_overdue: prefs.deadlineOverdue,
      session_reminder: prefs.sessionReminder,
      schedule_updates: prefs.scheduleUpdates,
      email: {
        enabled: prefs.email.enabled,
        deadline_24h: prefs.email.deadline24h,
        deadline_1h: prefs.email.deadline1h,
      },
    },
  }
}

export type NotificationSnapshot = {
  state: NotificationPersistedState
  preferences: NotificationPreferences
}

export function fromApiState(api: ApiNotificationState): NotificationSnapshot {
  const flag = (list: string[]) =>
    Object.fromEntries(list.map((id) => [id, true as const]))
  const p = api.preferences
  return {
    state: {
      readIds: flag(api.read_ids),
      dismissedIds: flag(api.dismissed_ids),
      snoozedUntil: Object.fromEntries(
        api.snoozed.map((item) => [item.id, item.until_ms]),
      ),
      scheduleUpdates: api.schedule_updates.map((item) => ({
        id: item.id,
        kind: "schedule_updated" as const,
        title: item.title,
        subject: item.subject,
        detail: item.detail,
        timestampMs: item.timestamp_ms,
      })),
    },
    preferences: {
      enabled: p.enabled,
      deadline24h: p.deadline_24h,
      deadline1h: p.deadline_1h,
      deadlineDue: p.deadline_due,
      deadlineOverdue: p.deadline_overdue,
      sessionReminder: p.session_reminder,
      scheduleUpdates: p.schedule_updates,
      email: {
        enabled: p.email.enabled,
        deadline24h: p.email.deadline_24h,
        deadline1h: p.email.deadline_1h,
      },
    },
  }
}

export function apiStateKey(state: ApiNotificationState): string {
  // Order-insensitive so reordering keys or ids does not cause a pointless write.
  const sorted = (list: string[]) => [...list].sort()
  return JSON.stringify({
    r: sorted(state.read_ids),
    d: sorted(state.dismissed_ids),
    s: [...state.snoozed].sort((a, b) => a.id.localeCompare(b.id)),
    u: state.schedule_updates,
    p: state.preferences,
  })
}

const DEFAULT_KEY = apiStateKey(
  toApiState(
    { readIds: {}, dismissedIds: {}, snoozedUntil: {}, scheduleUpdates: [] },
    DEFAULT_NOTIFICATION_PREFERENCES,
  ),
)

/** True for a state that was never customised (also what the server returns for a new user). */
export function isDefaultApiState(state: ApiNotificationState): boolean {
  return apiStateKey(state) === DEFAULT_KEY
}

/**
 * First sync after login: the server copy wins, except when the server has nothing yet
 * and this browser already has state (then the local copy seeds the server).
 */
export function chooseHydration(
  local: ApiNotificationState,
  remote: ApiNotificationState,
): { use: ApiNotificationState; push: boolean } {
  if (isDefaultApiState(remote) && !isDefaultApiState(local)) {
    return { use: local, push: true }
  }
  return { use: remote, push: false }
}
