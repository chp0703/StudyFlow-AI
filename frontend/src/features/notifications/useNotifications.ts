import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { apiEnabled } from "../../api/config"
import type { ApiTask } from "../../api/types"
import type { Task } from "../../types/task"
import {
  buildNotifications,
  reconcileExpiredSnoozes,
} from "./notificationEngine"
import {
  emptyNotificationState,
  loadNotificationPreferences,
  loadNotificationState,
  saveNotificationPreferences,
  saveNotificationState,
} from "./notificationStorage"
import { useNotificationSync } from "./useNotificationSync.ts"
import type { NotificationSnapshot } from "./notificationSync.ts"
import type {
  AppNotification,
  NotificationPersistedState,
  NotificationPreferences,
  ScheduleUpdateRecord,
} from "./types"

const RECONCILE_INTERVAL_MS = 45_000

export type UseNotificationsParams = {
  userId: string
  apiTasks?: ApiTask[]
  tasks: Task[]
  events: Task[]
}

export function useNotifications({
  userId,
  apiTasks,
  tasks,
  events,
}: UseNotificationsParams) {
  const [persisted, setPersisted] = useState<NotificationPersistedState>(() =>
    loadNotificationState(userId),
  )
  const [preferences, setPreferencesState] = useState<NotificationPreferences>(
    () => loadNotificationPreferences(userId),
  )
  const [nowMs, setNowMs] = useState(() => Date.now())
  const [bellPulse, setBellPulse] = useState(false)
  const loadedUserRef = useRef(userId)

  // Reload user-scoped state whenever the authenticated account changes.
  useEffect(() => {
    loadedUserRef.current = userId
    const loaded = loadNotificationState(userId)
    const { nextState } = reconcileExpiredSnoozes(loaded, Date.now())
    setPersisted(nextState)
    setPreferencesState(loadNotificationPreferences(userId))
    setNowMs(Date.now())
  }, [userId])

  // Applies a copy fetched from the server and keeps the localStorage cache in step.
  const applySnapshot = useCallback((snapshot: NotificationSnapshot) => {
    const { nextState } = reconcileExpiredSnoozes(snapshot.state, Date.now())
    saveNotificationState(loadedUserRef.current, nextState)
    saveNotificationPreferences(loadedUserRef.current, snapshot.preferences)
    setPersisted(nextState)
    setPreferencesState(snapshot.preferences)
  }, [])

  useNotificationSync({
    enabled: apiEnabled,
    userId,
    persisted,
    preferences,
    apply: applySnapshot,
  })

  const updatePreferences = useCallback(
    (
      updater:
        | NotificationPreferences
        | ((prev: NotificationPreferences) => NotificationPreferences),
    ) => {
      setPreferencesState((prev) => {
        const next = typeof updater === "function" ? updater(prev) : updater
        saveNotificationPreferences(loadedUserRef.current, next)
        return next
      })
    },
    [],
  )

  const updatePersisted = useCallback(
    (
      updater: (prev: NotificationPersistedState) => NotificationPersistedState,
    ) => {
      setPersisted((prev) => {
        const next = updater(prev)
        saveNotificationState(loadedUserRef.current, next)
        return next
      })
    },
    [],
  )

  const reconcile = useCallback(() => {
    const now = Date.now()
    setNowMs(now)
    setPersisted((prev) => {
      const { nextState, changed } = reconcileExpiredSnoozes(prev, now)
      if (changed) saveNotificationState(loadedUserRef.current, nextState)
      return changed ? nextState : prev
    })
  }, [])

  // Periodic reconciliation + window focus / visibility listeners.
  useEffect(() => {
    const timer = window.setInterval(reconcile, RECONCILE_INTERVAL_MS)
    const onFocus = () => reconcile()
    const onVisibility = () => {
      if (document.visibilityState === "visible") reconcile()
    }
    window.addEventListener("focus", onFocus)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener("focus", onFocus)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [reconcile])

  // Reconcile immediately when source data changes.
  useEffect(() => {
    reconcile()
  }, [apiTasks, tasks, events, reconcile])

  const notifications: AppNotification[] = useMemo(
    () =>
      buildNotifications(
        {
          apiTasks,
          tasks,
          events,
          nowMs,
        },
        persisted,
        preferences,
      ),
    [apiTasks, tasks, events, nowMs, persisted, preferences],
  )

  const unreadCount = useMemo(
    () => notifications.filter((item) => !item.read).length,
    [notifications],
  )

  const prevUnreadRef = useRef<number | null>(null)
  useEffect(() => {
    if (prevUnreadRef.current === null) {
      prevUnreadRef.current = unreadCount
      return
    }
    if (unreadCount > prevUnreadRef.current) {
      setBellPulse(true)
      const timer = window.setTimeout(() => setBellPulse(false), 650)
      prevUnreadRef.current = unreadCount
      return () => window.clearTimeout(timer)
    }
    prevUnreadRef.current = unreadCount
  }, [unreadCount])

  const markRead = useCallback(
    (id: string) => {
      updatePersisted((prev) => {
        if (prev.readIds[id]) return prev
        return {
          ...prev,
          readIds: { ...prev.readIds, [id]: true },
        }
      })
    },
    [updatePersisted],
  )

  const markUnread = useCallback(
    (id: string) => {
      updatePersisted((prev) => {
        if (!prev.readIds[id]) return prev
        const nextRead = { ...prev.readIds }
        delete nextRead[id]
        return { ...prev, readIds: nextRead }
      })
    },
    [updatePersisted],
  )

  const toggleRead = useCallback(
    (id: string) => {
      updatePersisted((prev) => {
        if (prev.readIds[id]) {
          const nextRead = { ...prev.readIds }
          delete nextRead[id]
          return { ...prev, readIds: nextRead }
        }
        return { ...prev, readIds: { ...prev.readIds, [id]: true } }
      })
    },
    [updatePersisted],
  )

  const markAllRead = useCallback(() => {
    if (notifications.length === 0) return
    updatePersisted((prev) => {
      const nextRead = { ...prev.readIds }
      for (const item of notifications) {
        nextRead[item.id] = true
      }
      return { ...prev, readIds: nextRead }
    })
  }, [notifications, updatePersisted])

  const snooze = useCallback(
    (id: string, minutes: number) => {
      const until = Date.now() + minutes * 60_000
      updatePersisted((prev) => ({
        ...prev,
        snoozedUntil: { ...prev.snoozedUntil, [id]: until },
      }))
    },
    [updatePersisted],
  )

  const dismiss = useCallback(
    (id: string) => {
      updatePersisted((prev) => ({
        ...prev,
        dismissedIds: { ...prev.dismissedIds, [id]: true },
      }))
      return () => {
        updatePersisted((prev) => {
          if (!prev.dismissedIds[id]) return prev
          const nextDismissed = { ...prev.dismissedIds }
          delete nextDismissed[id]
          return { ...prev, dismissedIds: nextDismissed }
        })
      }
    },
    [updatePersisted],
  )

  const clearAll = useCallback(() => {
    const idsToDismiss = new Set<string>([
      ...notifications.map((item) => item.id),
      ...Object.keys(persisted.snoozedUntil),
      ...persisted.scheduleUpdates.map((item) => item.id),
    ])
    const prevDismissed = { ...persisted.dismissedIds }
    const prevSnoozed = { ...persisted.snoozedUntil }

    updatePersisted((prev) => {
      const nextDismissed = { ...prev.dismissedIds }
      for (const id of idsToDismiss) {
        nextDismissed[id] = true
      }
      return {
        ...prev,
        dismissedIds: nextDismissed,
        snoozedUntil: {},
      }
    })

    return () => {
      updatePersisted((prev) => ({
        ...prev,
        dismissedIds: prevDismissed,
        snoozedUntil: prevSnoozed,
      }))
    }
  }, [notifications, persisted.dismissedIds, persisted.snoozedUntil, persisted.scheduleUpdates, updatePersisted])

  const hasClearable =
    notifications.length > 0 || Object.keys(persisted.snoozedUntil).length > 0

  const recordScheduleUpdate = useCallback(
    (input: { title: string; subject: string; detail: string }) => {
      const now = Date.now()
      const record: ScheduleUpdateRecord = {
        id: `schedule:${now}:${Math.random().toString(36).slice(2, 7)}`,
        kind: "schedule_updated",
        title: input.title,
        subject: input.subject,
        detail: input.detail,
        timestampMs: now,
      }
      updatePersisted((prev) => ({
        ...prev,
        scheduleUpdates: [record, ...prev.scheduleUpdates].slice(0, 20),
      }))
      setNowMs(now)
    },
    [updatePersisted],
  )

  const resetForTests = useCallback(() => {
    setPersisted(emptyNotificationState())
  }, [])

  return {
    notifications,
    unreadCount,
    bellPulse,
    nowMs,
    preferences,
    hasClearable,
    updatePreferences,
    markRead,
    markUnread,
    toggleRead,
    markAllRead,
    snooze,
    dismiss,
    clearAll,
    recordScheduleUpdate,
    reconcile,
    resetForTests,
  }
}
