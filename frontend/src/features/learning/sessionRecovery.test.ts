import assert from "node:assert/strict"
import test from "node:test"
import {
  clearSummaryKey,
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
