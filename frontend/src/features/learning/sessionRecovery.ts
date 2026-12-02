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
  const [id, key] = (storage.getItem(learningSummaryKey(userId)) ?? "").split("|")
  return id === sessionId && key ? key : null
}

export function clearSummaryKey(storage: KeyValueStorage, userId: string) {
  storage.removeItem(learningSummaryKey(userId))
}
