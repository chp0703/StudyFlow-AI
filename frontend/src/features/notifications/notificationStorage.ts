import type {
  NotificationPersistedState,
  NotificationPreferences,
} from "./types.ts"

const STORAGE_PREFIX = "studyflow_notifications_v1:"
const PREFS_PREFIX = "studyflow_notif_prefs_v1:"
const MAX_SCHEDULE_UPDATES = 20

export const DEFAULT_NOTIFICATION_PREFERENCES: NotificationPreferences = {
  enabled: true,
  deadline24h: true,
  deadline1h: true,
  deadlineDue: true,
  deadlineOverdue: true,
  sessionReminder: true,
  scheduleUpdates: true,
  email: { enabled: false, deadline24h: true, deadline1h: true },
}

export function notificationPrefsStorageKey(userId: string): string {
  const safeUser = userId.trim() || "demo"
  return `${PREFS_PREFIX}${safeUser}`
}

export function loadNotificationPreferences(
  userId: string,
): NotificationPreferences {
  if (typeof localStorage === "undefined") {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES }
  }
  try {
    const raw = localStorage.getItem(notificationPrefsStorageKey(userId))
    if (!raw) return { ...DEFAULT_NOTIFICATION_PREFERENCES }
    const parsed = JSON.parse(raw) as Partial<NotificationPreferences>
    return {
      enabled:
        typeof parsed.enabled === "boolean"
          ? parsed.enabled
          : DEFAULT_NOTIFICATION_PREFERENCES.enabled,
      deadline24h:
        typeof parsed.deadline24h === "boolean"
          ? parsed.deadline24h
          : DEFAULT_NOTIFICATION_PREFERENCES.deadline24h,
      deadline1h:
        typeof parsed.deadline1h === "boolean"
          ? parsed.deadline1h
          : DEFAULT_NOTIFICATION_PREFERENCES.deadline1h,
      deadlineDue:
        typeof parsed.deadlineDue === "boolean"
          ? parsed.deadlineDue
          : DEFAULT_NOTIFICATION_PREFERENCES.deadlineDue,
      deadlineOverdue:
        typeof parsed.deadlineOverdue === "boolean"
          ? parsed.deadlineOverdue
          : DEFAULT_NOTIFICATION_PREFERENCES.deadlineOverdue,
      sessionReminder:
        typeof parsed.sessionReminder === "boolean"
          ? parsed.sessionReminder
          : DEFAULT_NOTIFICATION_PREFERENCES.sessionReminder,
      scheduleUpdates:
        typeof parsed.scheduleUpdates === "boolean"
          ? parsed.scheduleUpdates
          : DEFAULT_NOTIFICATION_PREFERENCES.scheduleUpdates,
      email: {
        enabled:
          typeof parsed.email?.enabled === "boolean"
            ? parsed.email.enabled
            : DEFAULT_NOTIFICATION_PREFERENCES.email.enabled,
        deadline24h:
          typeof parsed.email?.deadline24h === "boolean"
            ? parsed.email.deadline24h
            : DEFAULT_NOTIFICATION_PREFERENCES.email.deadline24h,
        deadline1h:
          typeof parsed.email?.deadline1h === "boolean"
            ? parsed.email.deadline1h
            : DEFAULT_NOTIFICATION_PREFERENCES.email.deadline1h,
      },
    }
  } catch {
    return { ...DEFAULT_NOTIFICATION_PREFERENCES }
  }
}

export function saveNotificationPreferences(
  userId: string,
  prefs: NotificationPreferences,
): void {
  if (typeof localStorage === "undefined") return
  try {
    localStorage.setItem(
      notificationPrefsStorageKey(userId),
      JSON.stringify(prefs),
    )
  } catch {
    // Ignore storage errors.
  }
}

export function emptyNotificationState(): NotificationPersistedState {
  return {
    readIds: {},
    dismissedIds: {},
    snoozedUntil: {},
    scheduleUpdates: [],
  }
}

export function notificationStorageKey(userId: string): string {
  const safeUser = userId.trim() || "demo"
  return `${STORAGE_PREFIX}${safeUser}`
}

function isStringBoolRecord(value: unknown): value is Record<string, true> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every((v) => v === true)
}

function isNumberRecord(value: unknown): value is Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false
  return Object.values(value).every(
    (v) => typeof v === "number" && Number.isFinite(v),
  )
}

export function loadNotificationState(
  userId: string,
): NotificationPersistedState {
  if (typeof localStorage === "undefined") return emptyNotificationState()
  try {
    const raw = localStorage.getItem(notificationStorageKey(userId))
    if (!raw) return emptyNotificationState()
    const parsed = JSON.parse(raw) as Partial<NotificationPersistedState>
    return {
      readIds: isStringBoolRecord(parsed.readIds) ? parsed.readIds : {},
      dismissedIds: isStringBoolRecord(parsed.dismissedIds)
        ? parsed.dismissedIds
        : {},
      snoozedUntil: isNumberRecord(parsed.snoozedUntil)
        ? parsed.snoozedUntil
        : {},
      scheduleUpdates: Array.isArray(parsed.scheduleUpdates)
        ? parsed.scheduleUpdates
            .filter(
              (item) =>
                item &&
                typeof item === "object" &&
                typeof item.id === "string" &&
                typeof item.title === "string" &&
                typeof item.subject === "string" &&
                typeof item.detail === "string" &&
                typeof item.timestampMs === "number" &&
                Number.isFinite(item.timestampMs),
            )
            .slice(0, MAX_SCHEDULE_UPDATES)
        : [],
    }
  } catch {
    return emptyNotificationState()
  }
}

export function saveNotificationState(
  userId: string,
  state: NotificationPersistedState,
): void {
  if (typeof localStorage === "undefined") return
  try {
    const trimmed: NotificationPersistedState = {
      ...state,
      scheduleUpdates: state.scheduleUpdates.slice(0, MAX_SCHEDULE_UPDATES),
    }
    localStorage.setItem(
      notificationStorageKey(userId),
      JSON.stringify(trimmed),
    )
  } catch {
    // Ignore quota or private browsing storage errors.
  }
}
