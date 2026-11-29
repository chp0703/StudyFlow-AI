import assert from "node:assert/strict"
import test from "node:test"
import {
  assessmentRecoveryKey,
  clearAssessmentSnapshot,
  loadAssessmentSnapshot,
  saveAssessmentSnapshot,
  type AssessmentSnapshot,
} from "./assessmentRecovery.ts"
import type { QuizAttempt } from "../../api/types.ts"

function memoryStorage() {
  const values = new Map<string, string>()
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  }
}

const attempt = {
  attempt_id: "att-1",
  question_ids: ["q1", "q2"],
} as unknown as QuizAttempt

const snapshot: AssessmentSnapshot = {
  conversationId: "conv-1",
  materialId: "mat-1",
  stage: "practice",
  attempt,
  answers: { q1: "A" },
  quizIndex: 1,
}

test("snapshot round-trips and is scoped per user", () => {
  const storage = memoryStorage()
  saveAssessmentSnapshot(storage, "user-a", snapshot)
  assert.deepEqual(loadAssessmentSnapshot(storage, "user-a"), snapshot)
  assert.equal(loadAssessmentSnapshot(storage, "user-b"), null)
  assert.equal(assessmentRecoveryKey("user-a"), "studyflow_assessment_user-a")
  clearAssessmentSnapshot(storage, "user-a")
  assert.equal(loadAssessmentSnapshot(storage, "user-a"), null)
})

test("corrupt or unusable snapshots are ignored", () => {
  const storage = memoryStorage()
  const key = assessmentRecoveryKey("u")
  for (const raw of [
    "not json",
    "{}",
    JSON.stringify({ ...snapshot, stage: "results" }),
    JSON.stringify({ ...snapshot, materialId: null }),
    JSON.stringify({ ...snapshot, attempt: null }),
    JSON.stringify({ ...snapshot, attempt: { attempt_id: "x" } }),
  ]) {
    storage.setItem(key, raw)
    assert.equal(loadAssessmentSnapshot(storage, "u"), null, raw)
  }
})
