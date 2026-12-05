import type { ApiTask } from "../../api/types.ts"
import type { Task } from "../../types/task.ts"
import {
  PLANNER_TIMEZONE,
  vietnamClock,
  vietnamDate,
} from "../../utils/date.ts"
import type {
  AppNotification,
  NotificationFilter,
  NotificationGroup,
  NotificationKind,
  NotificationPersistedState,
  NotificationPreferences,
} from "./types.ts"
import { DEFAULT_NOTIFICATION_PREFERENCES } from "./notificationStorage.ts"

const MINUTE_MS = 60_000
const HOUR_MS = 60 * MINUTE_MS
const DAY_MS = 24 * HOUR_MS
const DUE_WINDOW_MS = 15 * MINUTE_MS
const MAX_OVERDUE_LOOKBACK_MS = 7 * DAY_MS

export type NotificationSourceInput = {
  apiTasks?: ApiTask[]
  tasks: Task[]
  events: Task[]
  nowMs?: number
}

/**
 * Parse a Vietnam civil date (YYYY-MM-DD) into an end-of-day epoch ms (+07:00).
 */
export function vietnamEndOfDayMs(isoDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null
  const parsed = Date.parse(`${isoDate}T23:59:59+07:00`)
  return Number.isFinite(parsed) ? parsed : null
}

/**
 * Parse a Vietnam civil date + HH:mm clock into epoch ms (+07:00).
 */
export function vietnamDateTimeMs(
  isoDate: string,
  clock: string,
): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return null
  if (!/^\d{2}:\d{2}$/.test(clock)) return null
  const parsed = Date.parse(`${isoDate}T${clock}:00+07:00`)
  return Number.isFinite(parsed) ? parsed : null
}

export function formatVietnamExactTime(ms: number): string {
  const date = new Date(ms)
  const clock = vietnamClock(date)
  const [year, month, day] = vietnamDate(date).split("-")
  return `${clock}, ${day}/${month}/${year}`
}

export function formatVietnamDateOnly(isoDate: string): string {
  const [year, month, day] = isoDate.split("-")
  if (!year || !month || !day) return isoDate
  return `${day}/${month}/${year}`
}

export function formatRelativeTime(
  timestampMs: number,
  nowMs: number = Date.now(),
): string {
  const diffMs = nowMs - timestampMs
  if (diffMs < MINUTE_MS) return "Vừa xong"
  if (diffMs < HOUR_MS) {
    return `${Math.floor(diffMs / MINUTE_MS)} phút trước`
  }
  const today = vietnamDate(new Date(nowMs))
  const targetDay = vietnamDate(new Date(timestampMs))
  if (today === targetDay) {
    return `${Math.floor(diffMs / HOUR_MS)} giờ trước`
  }
  const yesterday = vietnamDate(new Date(nowMs - DAY_MS))
  if (targetDay === yesterday) return "Hôm qua"
  const [, month, day] = targetDay.split("-")
  return `${day}/${month}`
}

function formatCountdown(msUntil: number): string {
  if (msUntil <= 0) {
    const overdueMs = Math.abs(msUntil)
    if (overdueMs < HOUR_MS) {
      const mins = Math.max(1, Math.floor(overdueMs / MINUTE_MS))
      return `Quá hạn ${mins} phút`
    }
    if (overdueMs < DAY_MS) {
      return `Quá hạn ${Math.floor(overdueMs / HOUR_MS)} giờ`
    }
    return `Quá hạn ${Math.floor(overdueMs / DAY_MS)} ngày`
  }
  if (msUntil < HOUR_MS) {
    return `Còn ${Math.max(1, Math.ceil(msUntil / MINUTE_MS))} phút`
  }
  const hours = Math.floor(msUntil / HOUR_MS)
  const mins = Math.floor((msUntil % HOUR_MS) / MINUTE_MS)
  if (hours < 24) {
    return mins > 0 ? `Còn ${hours} giờ ${mins} phút` : `Còn ${hours} giờ`
  }
  return "Còn 24 giờ"
}

type NormalizedTaskDeadline = {
  taskId: string
  title: string
  deadlineMs: number
  deadlineKey: string
  exactTimeLabel: string
  isDoneOrCancelled: boolean
}

function normalizeTaskDeadlines(
  input: NotificationSourceInput,
): NormalizedTaskDeadline[] {
  if (input.apiTasks && input.apiTasks.length > 0) {
    return input.apiTasks
      .map((t): NormalizedTaskDeadline | null => {
        const isDoneOrCancelled =
          t.status === "COMPLETED" || t.status === "CANCELLED"
        if (t.deadline_precision === "DATE") {
          const dateStr =
            t.deadline_date ?? vietnamDate(new Date(t.deadline_at))
          const ms = vietnamEndOfDayMs(dateStr)
          if (ms === null) return null
          return {
            taskId: t.task_id,
            title: t.title,
            deadlineMs: ms,
            deadlineKey: `DATE:${dateStr}`,
            exactTimeLabel: `23:59, ${formatVietnamDateOnly(dateStr)}`,
            isDoneOrCancelled,
          }
        }
        const ms = Date.parse(t.deadline_at)
        if (!Number.isFinite(ms)) return null
        return {
          taskId: t.task_id,
          title: t.title,
          deadlineMs: ms,
          deadlineKey: `DT:${t.deadline_at}`,
          exactTimeLabel: formatVietnamExactTime(ms),
          isDoneOrCancelled,
        }
      })
      .filter((x): x is NormalizedTaskDeadline => x !== null)
  }

  return input.tasks
    .map((t): NormalizedTaskDeadline | null => {
      if (!t.deadline) return null
      const ms = vietnamEndOfDayMs(t.deadline)
      if (ms === null) return null
      return {
        taskId: t.id,
        title: t.title,
        deadlineMs: ms,
        deadlineKey: `DATE:${t.deadline}`,
        exactTimeLabel: `23:59, ${formatVietnamDateOnly(t.deadline)}`,
        isDoneOrCancelled: t.done,
      }
    })
    .filter((x): x is NormalizedTaskDeadline => x !== null)
}

function deriveDeadlineNotification(
  task: NormalizedTaskDeadline,
  nowMs: number,
  readIds: Record<string, true>,
): AppNotification | null {
  if (task.isDoneOrCancelled) return null

  const msUntil = task.deadlineMs - nowMs
  // Do not flood with ancient overdue tasks older than 7 days.
  if (msUntil < -MAX_OVERDUE_LOOKBACK_MS) return null
  if (msUntil > DAY_MS) return null

  if (msUntil > HOUR_MS) {
    const id = `deadline:${task.taskId}:24h:${task.deadlineKey}`
    const triggerMs = task.deadlineMs - DAY_MS
    return {
      id,
      category: "deadline",
      kind: "deadline_24h",
      severity: "warning",
      title: "Deadline ngày mai",
      subject: task.title,
      detail: formatCountdown(msUntil),
      exactTimeLabel: `Hạn: ${task.exactTimeLabel}`,
      timestampMs: Math.min(nowMs, triggerMs),
      read: Boolean(readIds[id]),
      snoozable: true,
      target: { type: "task", taskId: task.taskId },
    }
  }

  if (msUntil > 0) {
    const id = `deadline:${task.taskId}:1h:${task.deadlineKey}`
    const triggerMs = task.deadlineMs - HOUR_MS
    return {
      id,
      category: "deadline",
      kind: "deadline_1h",
      severity: "warning",
      title: "Sắp đến hạn nộp bài",
      subject: task.title,
      detail: formatCountdown(msUntil),
      exactTimeLabel: `Hạn: ${task.exactTimeLabel}`,
      timestampMs: Math.min(nowMs, triggerMs),
      read: Boolean(readIds[id]),
      snoozable: true,
      target: { type: "task", taskId: task.taskId },
    }
  }

  if (msUntil >= -DUE_WINDOW_MS) {
    const id = `deadline:${task.taskId}:due:${task.deadlineKey}`
    return {
      id,
      category: "deadline",
      kind: "deadline_due",
      severity: "danger",
      title: "Công việc đã đến hạn",
      subject: task.title,
      detail: "Đến hạn ngay bây giờ",
      exactTimeLabel: `Hạn: ${task.exactTimeLabel}`,
      timestampMs: task.deadlineMs,
      read: Boolean(readIds[id]),
      snoozable: true,
      target: { type: "task", taskId: task.taskId },
    }
  }

  const id = `deadline:${task.taskId}:overdue:${task.deadlineKey}`
  return {
    id,
    category: "deadline",
    kind: "deadline_overdue",
    severity: "danger",
    title: "Công việc quá hạn",
    subject: task.title,
    detail: formatCountdown(msUntil),
    exactTimeLabel: `Hạn: ${task.exactTimeLabel}`,
    timestampMs: task.deadlineMs + DUE_WINDOW_MS,
    read: Boolean(readIds[id]),
    snoozable: true,
    target: { type: "task", taskId: task.taskId },
  }
}

function eventStartClock(event: Task): string | null {
  const match = event.time?.match(/^(\d{2}:\d{2})/)
  if (match) return match[1]
  if (typeof event.hour === "number") {
    const h = String(event.hour).padStart(2, "0")
    const m = String(event.minute ?? 0).padStart(2, "0")
    return `${h}:${m}`
  }
  return null
}

function deriveSessionNotification(
  event: Task,
  nowMs: number,
  readIds: Record<string, true>,
): AppNotification | null {
  if (event.done || !event.date) return null
  const startClock = eventStartClock(event)
  if (!startClock) return null

  const startMs = vietnamDateTimeMs(event.date, startClock)
  if (startMs === null) return null

  const msUntil = startMs - nowMs
  const sessionKey = `${event.date}_${startClock}`

  if (msUntil > 0 && msUntil <= DUE_WINDOW_MS) {
    const id = `session:${event.id}:15m:${sessionKey}`
    const triggerMs = startMs - DUE_WINDOW_MS
    return {
      id,
      category: "session",
      kind: "session_15m",
      severity: "session",
      title: "Buổi học sắp bắt đầu",
      subject: event.title,
      detail: `Bắt đầu sau ${Math.max(1, Math.ceil(msUntil / MINUTE_MS))} phút`,
      exactTimeLabel: `Lúc ${startClock}, ${formatVietnamDateOnly(event.date)}`,
      timestampMs: Math.min(nowMs, triggerMs),
      read: Boolean(readIds[id]),
      snoozable: true,
      target: { type: "session", eventId: event.id, date: event.date },
    }
  }

  if (msUntil <= 0 && msUntil >= -DUE_WINDOW_MS) {
    const id = `session:${event.id}:start:${sessionKey}`
    return {
      id,
      category: "session",
      kind: "session_start",
      severity: "session",
      title: "Đã đến giờ học",
      subject: event.title,
      detail: "Buổi học đang diễn ra",
      exactTimeLabel: `Lúc ${startClock}, ${formatVietnamDateOnly(event.date)}`,
      timestampMs: startMs,
      read: Boolean(readIds[id]),
      snoozable: true,
      target: { type: "session", eventId: event.id, date: event.date },
    }
  }

  return null
}

/**
 * Release any snoozes whose target time has passed, marking them unread again.
 */
export function reconcileExpiredSnoozes(
  state: NotificationPersistedState,
  nowMs: number = Date.now(),
): { nextState: NotificationPersistedState; changed: boolean } {
  const expiredIds = Object.entries(state.snoozedUntil)
    .filter(([, untilMs]) => nowMs >= untilMs)
    .map(([id]) => id)

  if (expiredIds.length === 0) {
    return { nextState: state, changed: false }
  }

  const nextSnoozed = { ...state.snoozedUntil }
  const nextRead = { ...state.readIds }
  for (const id of expiredIds) {
    delete nextSnoozed[id]
    delete nextRead[id]
  }

  return {
    nextState: {
      ...state,
      snoozedUntil: nextSnoozed,
      readIds: nextRead,
    },
    changed: true,
  }
}

export function isNotificationKindEnabled(
  kind: NotificationKind,
  prefs: NotificationPreferences,
): boolean {
  if (!prefs.enabled) return false
  switch (kind) {
    case "deadline_24h":
      return prefs.deadline24h
    case "deadline_1h":
      return prefs.deadline1h
    case "deadline_due":
      return prefs.deadlineDue
    case "deadline_overdue":
      return prefs.deadlineOverdue
    case "session_15m":
    case "session_start":
      return prefs.sessionReminder
    case "schedule_updated":
      return prefs.scheduleUpdates
  }
}

export function buildNotifications(
  source: NotificationSourceInput,
  persisted: NotificationPersistedState,
  preferences: NotificationPreferences = DEFAULT_NOTIFICATION_PREFERENCES,
): AppNotification[] {
  if (!preferences.enabled) return []
  const nowMs = source.nowMs ?? Date.now()
  const items: AppNotification[] = []
  const seen = new Set<string>()

  for (const task of normalizeTaskDeadlines(source)) {
    const notif = deriveDeadlineNotification(task, nowMs, persisted.readIds)
    if (!notif) continue
    if (!isNotificationKindEnabled(notif.kind, preferences)) continue
    if (persisted.dismissedIds[notif.id]) continue
    const snoozeUntil = persisted.snoozedUntil[notif.id]
    if (typeof snoozeUntil === "number" && nowMs < snoozeUntil) continue
    if (seen.has(notif.id)) continue
    seen.add(notif.id)
    items.push(notif)
  }

  for (const event of source.events) {
    const notif = deriveSessionNotification(event, nowMs, persisted.readIds)
    if (!notif) continue
    if (!isNotificationKindEnabled(notif.kind, preferences)) continue
    if (persisted.dismissedIds[notif.id]) continue
    const snoozeUntil = persisted.snoozedUntil[notif.id]
    if (typeof snoozeUntil === "number" && nowMs < snoozeUntil) continue
    if (seen.has(notif.id)) continue
    seen.add(notif.id)
    items.push(notif)
  }

  for (const update of persisted.scheduleUpdates) {
    if (!isNotificationKindEnabled(update.kind, preferences)) continue
    if (persisted.dismissedIds[update.id]) continue
    const snoozeUntil = persisted.snoozedUntil[update.id]
    if (typeof snoozeUntil === "number" && nowMs < snoozeUntil) continue
    if (seen.has(update.id)) continue
    seen.add(update.id)
    items.push({
      id: update.id,
      category: "schedule",
      kind: update.kind,
      severity: "schedule",
      title: update.title,
      subject: update.subject,
      detail: update.detail,
      exactTimeLabel: formatVietnamExactTime(update.timestampMs),
      timestampMs: update.timestampMs,
      read: Boolean(persisted.readIds[update.id]),
      snoozable: false,
      target: { type: "planner" },
    })
  }

  return items.sort((a, b) => b.timestampMs - a.timestampMs)
}

export function filterNotifications(
  items: AppNotification[],
  filter: NotificationFilter,
): AppNotification[] {
  if (filter === "unread") return items.filter((item) => !item.read)
  if (filter === "deadline") {
    return items.filter((item) => item.category === "deadline")
  }
  return items
}

export function groupNotifications(
  items: AppNotification[],
  nowMs: number = Date.now(),
): NotificationGroup[] {
  const todayStr = vietnamDate(new Date(nowMs))
  const todayItems: AppNotification[] = []
  const earlierItems: AppNotification[] = []

  for (const item of items) {
    const itemDate = vietnamDate(new Date(item.timestampMs))
    if (itemDate === todayStr) {
      todayItems.push(item)
    } else {
      earlierItems.push(item)
    }
  }

  const groups: NotificationGroup[] = []
  if (todayItems.length > 0) {
    groups.push({ key: "today", label: "Hôm nay", items: todayItems })
  }
  if (earlierItems.length > 0) {
    groups.push({ key: "earlier", label: "Trước đó", items: earlierItems })
  }
  return groups
}

export function formatBadgeCount(unreadCount: number): string {
  if (unreadCount <= 0) return ""
  if (unreadCount > 99) return "99+"
  return String(unreadCount)
}

export { PLANNER_TIMEZONE }
