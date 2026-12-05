import assert from "node:assert/strict"
import test from "node:test"
import type { ApiTask } from "../../api/types.ts"
import type { Task } from "../../types/task.ts"
import {
  buildNotifications,
  filterNotifications,
  formatBadgeCount,
  groupNotifications,
  reconcileExpiredSnoozes,
} from "./notificationEngine.ts"
import {
  DEFAULT_NOTIFICATION_PREFERENCES,
  emptyNotificationState,
  notificationPrefsStorageKey,
  notificationStorageKey,
} from "./notificationStorage.ts"

const NOW = Date.parse("2026-12-05T10:00:00+07:00")

function makeApiTask(overrides: Partial<ApiTask> = {}): ApiTask {
  return {
    task_id: "t-1",
    title: "Nộp báo cáo CTDL",
    description: null,
    start_at: "2026-12-05T08:00:00+07:00",
    available_from_at: null,
    deadline_at: "2026-12-05T18:00:00+07:00",
    deadline_precision: "DATETIME",
    deadline_date: null,
    deadline_timezone: "Asia/Ho_Chi_Minh",
    estimated_minutes: 60,
    remaining_minutes: 60,
    priority: 1,
    color: "#5846aa",
    status: "TODO",
    ...overrides,
  }
}

test("deadline thresholds coalesce into the most relevant reminder", () => {
  const tasks: ApiTask[] = [
    // 10 hours away -> deadline_24h
    makeApiTask({
      task_id: "t-24h",
      title: "Bài tập 24h",
      deadline_at: "2026-12-05T20:00:00+07:00",
    }),
    // 30 minutes away -> deadline_1h
    makeApiTask({
      task_id: "t-1h",
      title: "Bài tập 1h",
      deadline_at: "2026-12-05T10:30:00+07:00",
    }),
    // 5 minutes past -> deadline_due
    makeApiTask({
      task_id: "t-due",
      title: "Bài tập đến hạn",
      deadline_at: "2026-12-05T09:55:00+07:00",
    }),
    // 2 hours past -> deadline_overdue
    makeApiTask({
      task_id: "t-overdue",
      title: "Bài tập quá hạn",
      deadline_at: "2026-12-05T08:00:00+07:00",
    }),
  ]

  const result = buildNotifications(
    { apiTasks: tasks, tasks: [], events: [], nowMs: NOW },
    emptyNotificationState(),
  )

  assert.equal(result.length, 4)
  const byTask = new Map(
    result.map((n) => [
      n.target.type === "task" ? n.target.taskId : "",
      n.kind,
    ]),
  )
  assert.equal(byTask.get("t-24h"), "deadline_24h")
  assert.equal(byTask.get("t-1h"), "deadline_1h")
  assert.equal(byTask.get("t-due"), "deadline_due")
  assert.equal(byTask.get("t-overdue"), "deadline_overdue")
})

test("completed, cancelled, and ancient overdue tasks are excluded", () => {
  const tasks: ApiTask[] = [
    makeApiTask({
      task_id: "t-done",
      status: "COMPLETED",
      deadline_at: "2026-12-05T10:30:00+07:00",
    }),
    makeApiTask({
      task_id: "t-cancel",
      status: "CANCELLED",
      deadline_at: "2026-12-05T10:30:00+07:00",
    }),
    makeApiTask({
      task_id: "t-ancient",
      status: "TODO",
      deadline_at: "2026-11-20T10:00:00+07:00",
    }),
  ]

  const result = buildNotifications(
    { apiTasks: tasks, tasks: [], events: [], nowMs: NOW },
    emptyNotificationState(),
  )
  assert.equal(result.length, 0)
})

test("rescheduled deadline invalidates old reminder id and generates new one", () => {
  const original = makeApiTask({
    task_id: "t-resched",
    deadline_at: "2026-12-05T10:30:00+07:00",
  })
  const first = buildNotifications(
    { apiTasks: [original], tasks: [], events: [], nowMs: NOW },
    emptyNotificationState(),
  )
  assert.equal(first.length, 1)
  const oldId = first[0].id

  const rescheduled = makeApiTask({
    task_id: "t-resched",
    deadline_at: "2026-12-06T09:00:00+07:00",
  })
  const second = buildNotifications(
    { apiTasks: [rescheduled], tasks: [], events: [], nowMs: NOW },
    {
      ...emptyNotificationState(),
      dismissedIds: { [oldId]: true },
    },
  )
  assert.equal(second.length, 1)
  assert.notEqual(second[0].id, oldId)
  assert.equal(second[0].kind, "deadline_24h")
})

test("study session reminders fire 15m before and at start, excluding done", () => {
  const events: Task[] = [
    {
      id: "ev-15m",
      title: "Ôn tập Giải tích",
      time: "10:10–11:10",
      done: false,
      effort: 60,
      priority: 0.5,
      deadline: "2026-12-06",
      date: "2026-12-05",
      hour: 10,
    },
    {
      id: "ev-start",
      title: "Luyện đề Xác suất",
      time: "09:55–10:55",
      done: false,
      effort: 60,
      priority: 0.5,
      deadline: "2026-12-06",
      date: "2026-12-05",
      hour: 9,
    },
    {
      id: "ev-done",
      title: "Đã xong",
      time: "10:05–11:05",
      done: true,
      effort: 60,
      priority: 0.5,
      deadline: "2026-12-06",
      date: "2026-12-05",
      hour: 10,
    },
  ]

  const result = buildNotifications(
    { tasks: [], events, nowMs: NOW },
    emptyNotificationState(),
  )
  assert.equal(result.length, 2)
  assert.equal(result[0].category, "session")
  assert.equal(result[1].category, "session")
  const kinds = new Set(result.map((r) => r.kind))
  assert.deepEqual(kinds, new Set(["session_15m", "session_start"]))
})

test("snooze hides notification until due, then resurfaces as unread", () => {
  const task = makeApiTask({
    task_id: "t-snooze",
    deadline_at: "2026-12-05T10:30:00+07:00",
  })
  const initial = buildNotifications(
    { apiTasks: [task], tasks: [], events: [], nowMs: NOW },
    emptyNotificationState(),
  )
  const id = initial[0].id

  const snoozedState = {
    ...emptyNotificationState(),
    readIds: { [id]: true as const },
    snoozedUntil: { [id]: NOW + 15 * 60_000 },
  }

  // Hidden 5 minutes later
  const hidden = buildNotifications(
    { apiTasks: [task], tasks: [], events: [], nowMs: NOW + 5 * 60_000 },
    snoozedState,
  )
  assert.equal(hidden.length, 0)

  // Reconciled at 15 minutes -> resurfaces unread
  const { nextState, changed } = reconcileExpiredSnoozes(
    snoozedState,
    NOW + 15 * 60_000,
  )
  assert.equal(changed, true)
  const resurfaced = buildNotifications(
    { apiTasks: [task], tasks: [], events: [], nowMs: NOW + 15 * 60_000 },
    nextState,
  )
  assert.equal(resurfaced.length, 1)
  assert.equal(resurfaced[0].read, false)
})

test("filters, grouping, badge formatting, and user-scoped storage keys", () => {
  const items = buildNotifications(
    {
      apiTasks: [
        makeApiTask({
          task_id: "t-1",
          deadline_at: "2026-12-05T10:30:00+07:00",
        }),
      ],
      tasks: [],
      events: [],
      nowMs: NOW,
    },
    {
      ...emptyNotificationState(),
      scheduleUpdates: [
        {
          id: "sched-1",
          kind: "schedule_updated",
          title: "Đã cập nhật lịch học",
          subject: "Kế hoạch tuần",
          detail: "Đã xác nhận",
          timestampMs: NOW - 24 * 60 * 60_000,
        },
      ],
    },
  )

  assert.equal(filterNotifications(items, "all").length, 2)
  assert.equal(filterNotifications(items, "deadline").length, 1)
  assert.equal(filterNotifications(items, "unread").length, 2)

  const groups = groupNotifications(items, NOW)
  assert.deepEqual(
    groups.map((g) => g.label),
    ["Hôm nay", "Trước đó"],
  )

  assert.equal(formatBadgeCount(0), "")
  assert.equal(formatBadgeCount(7), "7")
  assert.equal(formatBadgeCount(100), "99+")

  assert.notEqual(
    notificationStorageKey("user-a"),
    notificationStorageKey("user-b"),
  )
  assert.notEqual(
    notificationPrefsStorageKey("user-a"),
    notificationPrefsStorageKey("user-b"),
  )
})

test("notification preferences disable specific categories or all notifications", () => {
  const tasks: ApiTask[] = [
    makeApiTask({
      task_id: "t-24h",
      deadline_at: "2026-12-05T20:00:00+07:00",
    }),
    makeApiTask({
      task_id: "t-1h",
      deadline_at: "2026-12-05T10:30:00+07:00",
    }),
  ]
  const events: Task[] = [
    {
      id: "ev-15m",
      title: "Ôn tập",
      time: "10:10–11:10",
      done: false,
      effort: 60,
      priority: 0.5,
      deadline: "2026-12-06",
      date: "2026-12-05",
      hour: 10,
    },
  ]

  const masterOff = buildNotifications(
    { apiTasks: tasks, tasks: [], events, nowMs: NOW },
    emptyNotificationState(),
    { ...DEFAULT_NOTIFICATION_PREFERENCES, enabled: false },
  )
  assert.equal(masterOff.length, 0)

  const only1h = buildNotifications(
    { apiTasks: tasks, tasks: [], events, nowMs: NOW },
    emptyNotificationState(),
    {
      ...DEFAULT_NOTIFICATION_PREFERENCES,
      deadline24h: false,
      sessionReminder: false,
    },
  )
  assert.equal(only1h.length, 1)
  assert.equal(only1h[0].kind, "deadline_1h")
})

test("clear-all persists dismissed ids while allowing future thresholds", () => {
  const task = makeApiTask({
    task_id: "t-future",
    deadline_at: "2026-12-05T20:00:00+07:00", // 10h away -> 24h reminder
  })
  const initial = buildNotifications(
    { apiTasks: [task], tasks: [], events: [], nowMs: NOW },
    emptyNotificationState(),
  )
  assert.equal(initial.length, 1)
  const clearedState = {
    ...emptyNotificationState(),
    dismissedIds: { [initial[0].id]: true as const },
  }

  // Same threshold stays cleared
  const afterClear = buildNotifications(
    { apiTasks: [task], tasks: [], events: [], nowMs: NOW + 60_000 },
    clearedState,
  )
  assert.equal(afterClear.length, 0)

  // Future 1h threshold (9h30m later) still fires normally
  const future1h = buildNotifications(
    {
      apiTasks: [task],
      tasks: [],
      events: [],
      nowMs: Date.parse("2026-12-05T19:30:00+07:00"),
    },
    clearedState,
  )
  assert.equal(future1h.length, 1)
  assert.equal(future1h[0].kind, "deadline_1h")
})
