export type NotificationCategory = "deadline" | "session" | "schedule"

export type NotificationKind = "deadline_24h" | "deadline_1h" | "deadline_due" | "deadline_overdue" | "session_15m" | "session_start" | "schedule_updated"

export type NotificationSeverity = "warning" | "danger" | "session" | "schedule"

export type NotificationFilter = "all" | "unread" | "deadline"

export type NotificationTarget =
  | { type: "task"; taskId: string }
  | { type: "session"; eventId: string; date?: string }
  | { type: "planner" }

export type AppNotification = {
  id: string
  category: NotificationCategory
  kind: NotificationKind
  severity: NotificationSeverity
  title: string
  subject: string
  detail: string
  exactTimeLabel?: string
  timestampMs: number
  read: boolean
  snoozable: boolean
  target: NotificationTarget
}

export type ScheduleUpdateRecord = {
  id: string
  kind: "schedule_updated"
  title: string
  subject: string
  detail: string
  timestampMs: number
}

export type NotificationPersistedState = {
  readIds: Record<string, true>
  dismissedIds: Record<string, true>
  snoozedUntil: Record<string, number>
  scheduleUpdates: ScheduleUpdateRecord[]
}

export type NotificationGroup = {
  key: "today" | "earlier"
  label: string
  items: AppNotification[]
}

export type NotificationPreferences = {
  enabled: boolean
  deadline24h: boolean
  deadline1h: boolean
  deadlineDue: boolean
  deadlineOverdue: boolean
  sessionReminder: boolean
  scheduleUpdates: boolean
  email: {
    enabled: boolean
    deadline24h: boolean
    deadline1h: boolean
  }
}
