import assert from "node:assert/strict"
import test from "node:test"
import {
  apiStateKey,
  chooseHydration,
  fromApiState,
  isDefaultApiState,
  toApiState,
} from "./notificationSync.ts"
import { DEFAULT_NOTIFICATION_PREFERENCES } from "./notificationStorage.ts"
import type { NotificationPersistedState } from "./types.ts"

const empty: NotificationPersistedState = {
  readIds: {},
  dismissedIds: {},
  snoozedUntil: {},
  scheduleUpdates: [],
}

const filled: NotificationPersistedState = {
  readIds: { a: true, b: true },
  dismissedIds: { x: true },
  snoozedUntil: { a: 100 },
  scheduleUpdates: [
    {
      id: "u1",
      kind: "schedule_updated",
      title: "Lịch đã cập nhật",
      subject: "Toán",
      detail: "Dời sang 9:00",
      timestampMs: 10,
    },
  ],
}

test("state round-trips through the API shape", () => {
  const prefs = {
    ...DEFAULT_NOTIFICATION_PREFERENCES,
    deadline1h: false,
    email: { enabled: true, deadline24h: false, deadline1h: true },
  }
  const back = fromApiState(toApiState(filled, prefs))
  assert.deepEqual(back.state, filled)
  assert.deepEqual(back.preferences, prefs)
})

test("toApiState respects the contract limits", () => {
  const many = Object.fromEntries(
    Array.from({ length: 250 }, (_, i) => [`id${i}`, true as const]),
  )
  const updates = Array.from({ length: 30 }, (_, i) => ({
    id: `u${i}`,
    kind: "schedule_updated" as const,
    title: "t".repeat(300),
    subject: "",
    detail: "d".repeat(900),
    timestampMs: i + 0.7,
  }))
  const api = toApiState(
    { ...empty, readIds: many, scheduleUpdates: updates },
    DEFAULT_NOTIFICATION_PREFERENCES,
  )
  assert.equal(api.read_ids.length, 200)
  assert.equal(api.schedule_updates.length, 20)
  assert.equal(api.schedule_updates[0].title.length, 200)
  assert.equal(api.schedule_updates[0].detail.length, 500)
  assert.equal(api.schedule_updates[0].timestamp_ms, 0)
})

test("apiStateKey ignores id order", () => {
  const a = toApiState(filled, DEFAULT_NOTIFICATION_PREFERENCES)
  const b = { ...a, read_ids: [...a.read_ids].reverse() }
  assert.equal(apiStateKey(a), apiStateKey(b))
})

test("an untouched state is the default", () => {
  const api = toApiState(empty, DEFAULT_NOTIFICATION_PREFERENCES)
  assert.equal(isDefaultApiState(api), true)
  assert.equal(
    isDefaultApiState(toApiState(filled, DEFAULT_NOTIFICATION_PREFERENCES)),
    false,
  )
})

test("hydration prefers the server, except when only this browser has state", () => {
  const blank = toApiState(empty, DEFAULT_NOTIFICATION_PREFERENCES)
  const full = toApiState(filled, DEFAULT_NOTIFICATION_PREFERENCES)
  assert.deepEqual(chooseHydration(blank, full), { use: full, push: false })
  assert.deepEqual(chooseHydration(full, blank), { use: full, push: true })
  assert.deepEqual(chooseHydration(blank, blank), { use: blank, push: false })
  const other = { ...full, read_ids: ["z"] }
  assert.deepEqual(chooseHydration(full, other), { use: other, push: false })
})
