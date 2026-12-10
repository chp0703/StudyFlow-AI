import { ApiError } from "../../api/client.ts"
import type { Endpoints } from "../../api/endpoints.ts"
import type {
  ActionPresentation,
  ActionReference,
  CandidateReviewPatch,
  MaterialChunk,
  OrchestratorReply,
  QuestionDraft,
  QuestionOption,
  QuizAttempt,
  QuizAttemptSubmissionData,
  TopicStatsItem,
} from "../../api/types.ts"
import { eligibleQuestions } from "./eligibleQuestions.ts"

export const uncertainDecisionMessage =
  "Chưa xác nhận được kết quả duyệt. Bản nháp vẫn được giữ lại. Bạn có thể thử lại an toàn."

export type PendingOperation = {
  fingerprint: string
  key: string
}

export const DEFAULT_GENERATION_COUNT = 5
export const MAX_GENERATION_COUNT = 10
export const MAX_QUIZ_QUESTION_COUNT = 50
export const MIN_REVISION_MINUTES = 15
export const MAX_REVISION_MINUTES = 240

export function revisionMinutes(value: string) {
  if (!/^\d+$/.test(value)) return null
  const minutes = Number(value)
  return minutes >= MIN_REVISION_MINUTES && minutes <= MAX_REVISION_MINUTES
    ? minutes
    : null
}

export function revisionMinutesError(value: string) {
  if (!value) return "Nhập thời lượng ôn tập."
  if (!/^\d+$/.test(value)) return "Thời lượng phải là số phút nguyên."
  return revisionMinutes(value) === null
    ? "Thời lượng ôn tập phải từ 15 đến 240 phút."
    : ""
}

export function validGenerationCount(value: number) {
  return Number.isInteger(value) && value >= 1 && value <= MAX_GENERATION_COUNT
}

export function defaultQuizQuestionCount(available: number) {
  return Math.min(
    DEFAULT_GENERATION_COUNT,
    Math.max(0, available),
    MAX_QUIZ_QUESTION_COUNT,
  )
}

export function quizQuestionCount(value: number, available: number) {
  const maximum = Math.min(Math.max(0, available), MAX_QUIZ_QUESTION_COUNT)
  return Number.isInteger(value) && value >= 1 && value <= maximum ? value : 0
}

export function generationResultMessage(requested: number, actual: number) {
  return actual === requested
    ? `Đã nhận ${actual} câu nháp để bạn duyệt.`
    : `Đã nhận ${actual} câu nháp từ yêu cầu ${requested} câu.`
}

export function generateQuestionDraftBatch(
  assessmentApi: Pick<Endpoints, "generateQuestionDrafts">,
  conversationId: string,
  materialId: string,
  topic: string,
  count: number,
  idempotencyKey: string,
) {
  if (!validGenerationCount(count))
    throw new RangeError("Question count must be an integer from 1 to 10.")
  return assessmentApi.generateQuestionDrafts(
    conversationId,
    materialId,
    topic,
    "MCQ",
    count,
    idempotencyKey,
  )
}

export async function runGenerationOnce(
  lock: { current: boolean },
  operation: () => Promise<void>,
) {
  if (lock.current) return false
  lock.current = true
  try {
    await operation()
    return true
  } finally {
    lock.current = false
  }
}

export function operationFor(
  existing: PendingOperation | null,
  fingerprint: string,
  createKey: () => string = () => crypto.randomUUID(),
): PendingOperation {
  return existing?.fingerprint === fingerprint
    ? existing
    : { fingerprint, key: createKey() }
}

export function decisionFingerprint(
  reference: ActionReference,
  decision: "APPROVE" | "REJECT",
) {
  return JSON.stringify({ reference, decision })
}

export function attemptQuestionIds(
  questions: QuestionDraft[],
  materialId: string,
  selectedCount = MAX_QUIZ_QUESTION_COUNT,
) {
  return eligibleQuestions(questions, materialId)
    .slice(0, Math.min(MAX_QUIZ_QUESTION_COUNT, Math.max(0, selectedCount)))
    .map((question) => question.question_id)
}

export function createQuizFromVerified(
  assessmentApi: Pick<Endpoints, "createQuizAttempt">,
  materialId: string,
  questions: QuestionDraft[],
  selectedCount: number,
  idempotencyKey: string,
) {
  return assessmentApi.createQuizAttempt(
    materialId,
    attemptQuestionIds(questions, materialId, selectedCount),
    "MANUAL",
    null,
    idempotencyKey,
  )
}

export function quizAnswerSummary(
  questionIds: string[],
  answers: Record<string, string>,
) {
  const answered = questionIds.filter((id) => Boolean(answers[id])).length
  return {
    total: questionIds.length,
    answered,
    unanswered: questionIds.length - answered,
  }
}

export function referencedSources(
  draft: { source_chunk_ids: string[] },
  chunks: MaterialChunk[],
) {
  const byId = new Map(chunks.map((chunk) => [chunk.chunk_id, chunk]))
  return draft.source_chunk_ids.map((chunkId) => ({
    chunkId,
    chunk: byId.get(chunkId) ?? null,
  }))
}

export type QuizReviewStatus = "correct" | "incorrect" | "omitted" | "invalid"
export type QuizReviewFilter = "all" | "incorrect" | "correct" | "omitted"

export type QuizReviewItem = {
  index: number
  questionId: string
  stem: string
  topic: string
  options: QuestionOption[]
  selectedOptionId: string | null
  selectedOptionText: string | null
  correctOptionId: string | null
  correctOptionText: string | null
  explanation: string | null
  sourceChunkIds: string[]
  status: QuizReviewStatus
}

/**
 * Joins a submitted attempt's graded responses with verified question metadata
 * so Step 4 can display per-question correctness, choices, explanations, and citations.
 */
export function quizAttemptReviewItems(
  result: QuizAttemptSubmissionData,
  questions: QuestionDraft[],
): QuizReviewItem[] {
  const questionById = new Map(questions.map((q) => [q.question_id, q]))
  const responseById = new Map(
    result.responses.map((response) => [response.question_id, response]),
  )
  return result.attempt.question_ids.map((questionId, idx) => {
    const question = questionById.get(questionId)
    const response = responseById.get(questionId)
    const options = question?.options ?? []
    const selectedOptionId = response?.selected_option_id ?? null
    const selectedOptionText = selectedOptionId
      ? (options.find((opt) => opt.option_id === selectedOptionId)?.text ??
        null)
      : null
    const correctOptionId = question?.answer_key ?? null
    const correctOptionText = correctOptionId
      ? (options.find((opt) => opt.option_id === correctOptionId)?.text ?? null)
      : null
    let status: QuizReviewStatus = "omitted"
    if (response?.is_correct === true) status = "correct"
    else if (response?.is_correct === false) status = "incorrect"
    else if (response?.validity === "INVALID") status = "invalid"
    return {
      index: idx + 1,
      questionId,
      stem: question?.stem ?? `Câu hỏi ${idx + 1}`,
      topic: question?.topic ?? "",
      options,
      selectedOptionId,
      selectedOptionText,
      correctOptionId,
      correctOptionText,
      explanation: question?.explanation ?? null,
      sourceChunkIds: question?.source_chunk_ids ?? [],
      status,
    }
  })
}

/** Filters per-question review items by outcome tab for Step 4 inspection. */
export function filterQuizReviewItems(
  items: QuizReviewItem[],
  filter: QuizReviewFilter,
): QuizReviewItem[] {
  if (filter === "all") return items
  return items.filter((item) => item.status === filter)
}

function roundedPercent(numerator: number, denominator: number) {
  return Math.floor((numerator * 20000 + denominator) / (2 * denominator)) / 100
}

export type AttemptScorePresentation = {
  percentText: string
  ratioText: string | null
  caption: string
  usesHistoricDenominator: boolean
}

/**
 * Formats a submitted attempt's score as `correct/total (server%)` for new
 * total-question scoring (including `0/N (0%)` when all omitted), while
 * preserving historic `null` scores and matching the historic valid-answer
 * denominator when a replayed percentage only matches `correct / valid`.
 */
export function attemptScorePresentation(
  attempt: Pick<
    QuizAttempt,
    | "correct_count"
    | "total_questions"
    | "valid_response_count"
    | "score_percent"
  >,
): AttemptScorePresentation {
  const { correct_count, total_questions, valid_response_count, score_percent } =
    attempt

  if (score_percent === null) {
    return {
      percentText: "—",
      ratioText: null,
      caption:
        "Điểm lịch sử chưa xác định do chưa có câu trả lời hợp lệ trước đây.",
      usesHistoricDenominator: true,
    }
  }

  const totalScore =
    total_questions > 0 ? roundedPercent(correct_count, total_questions) : null
  const validScore =
    valid_response_count > 0
      ? roundedPercent(correct_count, valid_response_count)
      : null
  const matchesTotal =
    totalScore !== null && Math.abs(score_percent - totalScore) < 1e-9
  const matchesHistoricValid =
    validScore !== null &&
    valid_response_count !== total_questions &&
    Math.abs(score_percent - validScore) < 1e-9 &&
    !matchesTotal

  if (matchesHistoricValid) {
    return {
      percentText: `${score_percent}%`,
      ratioText: `${correct_count}/${valid_response_count}`,
      caption: `Điểm lịch sử tính trên ${valid_response_count} câu trả lời hợp lệ.`,
      usesHistoricDenominator: true,
    }
  }

  return {
    percentText: `${score_percent}%`,
    ratioText: `${correct_count}/${total_questions}`,
    caption:
      "Điểm do máy chủ chấm trên tổng số câu; câu bỏ qua tính 0 điểm và vẫn được thống kê riêng.",
    usesHistoricDenominator: false,
  }
}

export function observedErrorSummary(counts: {
  graded_question_count?: number
  valid_response_count: number
  error_count: number
}) {
  const hasGradedCount = typeof counts.graded_question_count === "number"
  const denominator = hasGradedCount
    ? counts.graded_question_count!
    : counts.valid_response_count
  const unit = hasGradedCount ? "câu sai hoặc bỏ qua" : "câu sai"
  return {
    hasGradedCount,
    denominator,
    unit,
    text: `${counts.error_count}/${denominator} ${unit}`,
  }
}

export function hasTopicRecommendationEvidence(
  item:
    | Pick<
        TopicStatsItem,
        | "status"
        | "error_count"
        | "graded_question_count"
        | "valid_response_count"
      >
    | undefined,
) {
  if (!item || item.status !== "AVAILABLE") return false
  const denominator =
    typeof item.graded_question_count === "number"
      ? item.graded_question_count
      : item.valid_response_count
  return denominator > 0 && item.error_count > 0
}

export function recommendationFromReply(reply: OrchestratorReply) {
  const presentation = reply.result?.data as ActionPresentation | undefined
  const reference = reply.action_reference
  if (
    reply.state !== "AWAITING_APPROVAL" ||
    !presentation?.revision_recommendation ||
    !reference ||
    typeof presentation.pending_action.version !== "number" ||
    reference.target_type !== "PENDING_ACTION" ||
    reference.action_id !== presentation.pending_action.action_id ||
    reference.action_version !== presentation.pending_action.version
  )
    return null
  return { presentation, reference }
}

type DecisionApi = Pick<Endpoints, "decide" | "listAssessmentQuestions">

export type QuestionDecisionOutcome = {
  kind: "resolved"
  questions: QuestionDraft[]
} | { kind: "resolved_refresh_failed" } | {
  kind: "uncertain"
  message: string
} | {
  kind: "blocked"
  message: string
}

export async function submitQuestionDecision(
  assessmentApi: DecisionApi,
  conversationId: string,
  materialId: string,
  reference: ActionReference,
  decision: "APPROVE" | "REJECT",
  idempotencyKey: string,
): Promise<QuestionDecisionOutcome> {
  let reply
  try {
    reply = await assessmentApi.decide(
      conversationId,
      reference,
      decision,
      idempotencyKey,
    )
  } catch (error) {
    if (!(error instanceof ApiError) || error.retryable)
      return { kind: "uncertain", message: uncertainDecisionMessage }
    return { kind: "blocked", message: error.message }
  }

  if (reply.state !== "SUCCEEDED") {
    if (reply.error?.retryable)
      return { kind: "uncertain", message: uncertainDecisionMessage }
    return {
      kind: "blocked",
      message:
        reply.error?.message ??
        "Máy chủ không chấp nhận quyết định này. Hãy kiểm tra lại trạng thái trước khi tiếp tục.",
    }
  }

  try {
    return {
      kind: "resolved",
      questions: await assessmentApi.listAssessmentQuestions({
        material_id: materialId,
      }),
    }
  } catch {
    return { kind: "resolved_refresh_failed" }
  }
}

function vietnamInstant(date: string, time: string) {
  return new Date(`${date}T${time}:00+07:00`).toISOString()
}

export function revisionCandidatePatch(
  candidateVersion: number,
  startDate: string,
  startTime: string,
  deadlineDate: string,
  deadlineTime: string,
): CandidateReviewPatch | null {
  if (!startDate || !startTime || !deadlineDate || !deadlineTime) return null
  const startAt = vietnamInstant(startDate, startTime)
  const deadlineAt = vietnamInstant(deadlineDate, deadlineTime)
  if (startAt >= deadlineAt) return null
  return {
    candidate_patch: {
      start_at: startAt,
      deadline_at: deadlineAt,
      deadline_precision: "DATETIME",
      deadline_timezone: "Asia/Ho_Chi_Minh",
    },
    expected_candidate_version: candidateVersion,
  }
}
