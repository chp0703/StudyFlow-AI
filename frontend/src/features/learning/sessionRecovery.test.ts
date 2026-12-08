import assert from "node:assert/strict"
import test from "node:test"
import {
  addSavedOutcome,
  clearSummaryKey,
  loadSavedOutcomes,
  MAX_SAVED_OUTCOMES,
  loadSummaryKey,
  saveSummaryKey,
  clearLearningSessionId,
  learningSessionKey,
  loadLearningSessionId,
  saveLearningSessionId,
} from "./sessionRecovery.ts"

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }
}

test("session recovery is user-scoped and stores only the session id", () => {
  const storage = memoryStorage()
  saveLearningSessionId(storage, "user-a", "session-1")
  assert.equal(loadLearningSessionId(storage, "user-a"), "session-1")
  assert.equal(loadLearningSessionId(storage, "user-b"), null)
  assert.equal(
    learningSessionKey("user-a"),
    "studyflow_learning_session_user-a",
  )
  clearLearningSessionId(storage, "user-a")
  assert.equal(loadLearningSessionId(storage, "user-a"), null)
})

test("summary key is user- and session-scoped and clears after the decision", () => {
  const storage = memoryStorage()
  saveSummaryKey(storage, "user-a", "session-1", "key-1")
  assert.equal(loadSummaryKey(storage, "user-a", "session-1"), "key-1")
  assert.equal(loadSummaryKey(storage, "user-a", "session-2"), null)
  assert.equal(loadSummaryKey(storage, "user-b", "session-1"), null)
  clearSummaryKey(storage, "user-a")
  assert.equal(loadSummaryKey(storage, "user-a", "session-1"), null)
})

test("saved outcomes are user-scoped, newest first, deduplicated and capped", () => {
  const storage = memoryStorage()
  const outcome = (id: string) => ({
    session_id: id,
    goal: "Ôn đạo hàm",
    summary: "Đã học $f'(x)$",
    topics: ["Đạo hàm"],
    duration_minutes: 25,
    saved_at: "2026-12-05T10:00:00Z",
  })
  addSavedOutcome(storage, "user-a", outcome("s1"))
  addSavedOutcome(storage, "user-a", outcome("s2"))
  addSavedOutcome(storage, "user-a", outcome("s1"))
  assert.deepEqual(
    loadSavedOutcomes(storage, "user-a").map((item) => item.session_id),
    ["s1", "s2"],
  )
  assert.deepEqual(loadSavedOutcomes(storage, "user-b"), [])
  for (let i = 0; i < MAX_SAVED_OUTCOMES + 5; i++)
    addSavedOutcome(storage, "user-a", outcome(`n${i}`))
  assert.equal(loadSavedOutcomes(storage, "user-a").length, MAX_SAVED_OUTCOMES)
})

test("corrupt saved outcomes read as an empty list", () => {
  const storage = memoryStorage()
  storage.setItem("studyflow_learning_outcomes_user-a", "{not json")
  assert.deepEqual(loadSavedOutcomes(storage, "user-a"), [])
})
