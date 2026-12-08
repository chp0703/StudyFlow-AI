export type KeyValueStorage = Pick<Storage, "getItem" | "setItem" | "removeItem">

export const learningSessionKey = (userId: string) =>
  `studyflow_learning_session_${userId}`

export function loadLearningSessionId(
  storage: KeyValueStorage,

  userId: string,
) {
  const value = storage.getItem(learningSessionKey(userId))

  return value?.trim() || null
}

export function saveLearningSessionId(
  storage: KeyValueStorage,

  userId: string,

  sessionId: string,
) {
  storage.setItem(learningSessionKey(userId), sessionId)
}

export function clearLearningSessionId(
  storage: KeyValueStorage,

  userId: string,
) {
  storage.removeItem(learningSessionKey(userId))
}

// The summary key lets F5 replay the stored receipt and reopen the pending summary.

export const learningSummaryKey = (userId: string) =>
  `studyflow_learning_summary_${userId}`

export function saveSummaryKey(
  storage: KeyValueStorage,

  userId: string,

  sessionId: string,

  key: string,
) {
  storage.setItem(learningSummaryKey(userId), `${sessionId}|${key}`)
}

export function loadSummaryKey(
  storage: KeyValueStorage,

  userId: string,

  sessionId: string,
) {
  const [id, key] = (storage.getItem(learningSummaryKey(userId)) ?? "").split(
    "|",
  )

  return id === sessionId && key ? key : null
}

export function clearSummaryKey(storage: KeyValueStorage, userId: string) {
  storage.removeItem(learningSummaryKey(userId))
}

// shortcut: no API reads a saved SessionOutcome back yet, so each server-confirmed outcome is kept in this
// browser only; replace with a list endpoint if results must follow the user across devices.
export type SavedLearningOutcome = {
  session_id: string
  goal: string
  summary: string
  topics: string[]
  duration_minutes: number
  saved_at: string
}

export const MAX_SAVED_OUTCOMES = 20

export const savedOutcomesKey = (userId: string) =>
  `studyflow_learning_outcomes_${userId}`

export function loadSavedOutcomes(
  storage: KeyValueStorage,
  userId: string,
): SavedLearningOutcome[] {
  try {
    const value: unknown = JSON.parse(
      storage.getItem(savedOutcomesKey(userId)) ?? "[]",
    )
    return Array.isArray(value) ? value as SavedLearningOutcome[] : []
  } catch {
    return []
  }
}

export function addSavedOutcome(
  storage: KeyValueStorage,
  userId: string,
  outcome: SavedLearningOutcome,
): SavedLearningOutcome[] {
  const next = [
    outcome,
    ...loadSavedOutcomes(storage, userId).filter(
      (item) => item.session_id !== outcome.session_id,
    ),
  ].slice(0, MAX_SAVED_OUTCOMES)
  storage.setItem(savedOutcomesKey(userId), JSON.stringify(next))
  return next
}
