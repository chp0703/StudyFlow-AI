import type { QuizAttempt } from "../../api/types.ts"

export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

export type RecoverableStage = "materials" | "questions" | "practice"

// Only what the server cannot give back after F5: its attempt is created server-side but answers are sent on submit.
export type AssessmentSnapshot = {
  conversationId: string
  materialId: string | null
  stage: RecoverableStage
  attempt: QuizAttempt | null
  answers: Record<string, string>
  quizIndex: number
}

export const assessmentRecoveryKey = (userId: string) =>
  `studyflow_assessment_${userId}`

const isString = (value: unknown): value is string =>
  typeof value === "string" && value.length > 0

export function loadAssessmentSnapshot(
  storage: KeyValueStorage,
  userId: string,
): AssessmentSnapshot | null {
  try {
    const raw = storage.getItem(assessmentRecoveryKey(userId))
    if (!raw) return null
    const value = JSON.parse(raw) as Partial<AssessmentSnapshot> | null
    if (!value || !isString(value.conversationId)) return null
    const stage = value.stage
    if (stage !== "materials" && stage !== "questions" && stage !== "practice")
      return null
    const attempt = value.attempt ?? null
    if (
      attempt &&
      (!isString(attempt.attempt_id) || !Array.isArray(attempt.question_ids))
    )
      return null
    const materialId = isString(value.materialId) ? value.materialId : null
    // A quiz in progress without its material or attempt cannot be resumed.
    if (stage !== "materials" && !materialId) return null
    if (stage === "practice" && !attempt) return null
    return {
      conversationId: value.conversationId,
      materialId,
      stage,
      attempt,
      answers:
        value.answers && typeof value.answers === "object" ? value.answers : {},
      quizIndex:
        typeof value.quizIndex === "number" && value.quizIndex >= 0
          ? value.quizIndex
          : 0,
    }
  } catch {
    return null
  }
}

export function saveAssessmentSnapshot(
  storage: KeyValueStorage,
  userId: string,
  snapshot: AssessmentSnapshot,
) {
  try {
    storage.setItem(assessmentRecoveryKey(userId), JSON.stringify(snapshot))
  } catch {
    // Storage may be full or blocked; recovery is best effort.
  }
}

export function clearAssessmentSnapshot(
  storage: KeyValueStorage,
  userId: string,
) {
  try {
    storage.removeItem(assessmentRecoveryKey(userId))
  } catch {
    // Same as above.
  }
}
