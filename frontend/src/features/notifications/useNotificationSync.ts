import { useCallback, useEffect, useRef, useState } from "react"
import { api } from "../../api"
import {
  apiStateKey,
  chooseHydration,
  fromApiState,
  toApiState,
  type NotificationSnapshot,
} from "./notificationSync.ts"
import type {
  NotificationPersistedState,
  NotificationPreferences,
} from "./types"

const PUSH_DELAY_MS = 1000
const RETRY_DELAY_MS = 15_000

type Params = {
  enabled: boolean
  userId: string
  persisted: NotificationPersistedState
  preferences: NotificationPreferences
  apply: (snapshot: NotificationSnapshot) => void
}

/**
 * API mode only: keeps the notification state (read/dismissed/snoozed, schedule log, preferences)
 * in step with the server so it follows the account across browsers. localStorage stays the cache,
 * so a failed request never blocks the UI; it is retried on the next change, focus or after a delay.
 */
export function useNotificationSync({
  enabled,
  userId,
  persisted,
  preferences,
  apply,
}: Params) {
  const [hydrated, setHydrated] = useState(false)
  const [hydrateTick, setHydrateTick] = useState(0)
  const [pushTick, setPushTick] = useState(0)
  const lastSynced = useRef<string | null>(null)
  const generation = useRef(0)
  const latest = useRef({ persisted, preferences })
  latest.current = { persisted, preferences }
  const applyRef = useRef(apply)
  applyRef.current = apply

  const pull = useCallback(async (first: boolean) => {
    const gen = generation.current
    try {
      const remote = (await api.getNotificationState()).data
      if (gen !== generation.current) return
      const local = toApiState(
        latest.current.persisted,
        latest.current.preferences,
      )
      const remoteKey = apiStateKey(remote)
      if (first) {
        const choice = chooseHydration(local, remote)
        // When this browser seeds the server, the diff against lastSynced triggers the push.
        lastSynced.current = remoteKey
        if (!choice.push) applyRef.current(fromApiState(remote))
        setHydrated(true)
      } else if (
        apiStateKey(local) === lastSynced.current &&
        remoteKey !== lastSynced.current
      ) {
        // Nothing unsent here, so adopt the change made on another device.
        lastSynced.current = remoteKey
        applyRef.current(fromApiState(remote))
      }
    } catch {
      if (first && gen === generation.current) {
        window.setTimeout(
          () => setHydrateTick((tick) => tick + 1),
          RETRY_DELAY_MS,
        )
      }
    }
  }, [])

  // First sync (and retry) for the signed-in account.
  useEffect(() => {
    generation.current += 1
    lastSynced.current = null
    setHydrated(false)
    if (!enabled) return
    void pull(true)
  }, [enabled, userId, hydrateTick, pull])

  // Push local changes shortly after they stop.
  useEffect(() => {
    if (!enabled || !hydrated) return
    const body = toApiState(persisted, preferences)
    const key = apiStateKey(body)
    if (key === lastSynced.current) return
    const gen = generation.current
    let retry: number | undefined
    const timer = window.setTimeout(() => {
      api
        .putNotificationState(body)
        .then(() => {
          if (gen === generation.current) lastSynced.current = key
        })
        .catch(() => {
          retry = window.setTimeout(
            () => setPushTick((tick) => tick + 1),
            RETRY_DELAY_MS,
          )
        })
    }, PUSH_DELAY_MS)
    return () => {
      window.clearTimeout(timer)
      if (retry !== undefined) window.clearTimeout(retry)
    }
  }, [enabled, hydrated, persisted, preferences, pushTick])

  // Pick up changes from other devices when this tab comes back.
  useEffect(() => {
    if (!enabled || !hydrated) return
    const refresh = () => void pull(false)
    const onVisibility = () => {
      if (document.visibilityState === "visible") refresh()
    }
    window.addEventListener("focus", refresh)
    document.addEventListener("visibilitychange", onVisibility)
    return () => {
      window.removeEventListener("focus", refresh)
      document.removeEventListener("visibilitychange", onVisibility)
    }
  }, [enabled, hydrated, pull])
}
