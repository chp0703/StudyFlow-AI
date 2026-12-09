import { useEffect, useMemo, useRef, useState, type FormEvent } from "react"

import {
  BookOpenCheck,
  CircleAlert,
  Lightbulb,
  LoaderCircle,
  MessageSquareText,
  RotateCcw,
  ArrowUp,
  Sparkles,
} from "lucide-react"

import { api } from "../../api"

import { ApiError } from "../../api/client"

import type {
  DailyLearningMaterial,
  DailyLearningSession as Session,
  DailyLearningSummaryData,
  DailyLearningTurn,
} from "../../api/types"

import Button from "../../components/ui/Button"

import Card from "../../components/ui/Card"

import { useToastNotice } from "../../utils/useToastNotice"

import CitationChip from "./CitationChip"

import {
  applyServerHintLevel,
  hintButtonLabel,
  initialHintState,
  resetHintState,
} from "./hintState"

import {
  learningError,
  mapLearningTurn,
  unsupportedTurnDetail,
} from "./learningApi"

import LearningMessageContent from "./LearningMessageContent"

import SavedOutcomes from "./SavedOutcomes"

import {
  addSavedOutcome,
  clearSummaryKey,
  loadSavedOutcomes,
  loadSummaryKey,
  type SavedLearningOutcome,
  saveSummaryKey,
  clearLearningSessionId,
  loadLearningSessionId,
  saveLearningSessionId,
} from "./sessionRecovery"

import SessionSummaryModal from "./SessionSummaryModal"

type TurnAttempt = {
  kind: "ASK" | "HINT"

  text?: string

  key: string
}

const exampleQuestions = [
  "Tóm tắt các ý chính trong tài liệu",

  "Giải thích khái niệm khó nhất",

  "Gợi ý câu hỏi để tự kiểm tra",
]

export default function LearningSession({
  userId,

  isActive = true,

  selectedMaterials,

  materials,

  plannerBlockId,

  initialGoal,

  onActiveSessionChange,

  notify,
}: {
  userId: string

  isActive?: boolean

  selectedMaterials: DailyLearningMaterial[]

  materials: DailyLearningMaterial[]

  plannerBlockId: string | null

  initialGoal: string

  onActiveSessionChange?: (materialIds: string[] | null) => void

  notify?: (message: string) => void
}) {
  const [goal, setGoal] = useState(initialGoal)

  const [contextReady, setContextReady] = useState(!plannerBlockId)

  const [session, setSession] = useState<Session | null>(null)

  const [turns, setTurns] = useState<DailyLearningTurn[]>([])

  const [input, setInput] = useState("")

  const [hint, setHint] = useState(initialHintState)

  const [busy, setBusy] = useState("")

  const [error, setError] = useState("")

  const [notice, setNotice] = useState("")

  useToastNotice(notice, setNotice, notify)

  const [expired, setExpired] = useState(false)

  const [summary, setSummary] = useState<DailyLearningSummaryData | null>(null)

  const [summaryError, setSummaryError] = useState("")

  const [savedOutcomes, setSavedOutcomes] = useState<SavedLearningOutcome[]>(
    [],
  )

  const createKey = useRef("")

  const turnAttempt = useRef<TurnAttempt | null>(null)

  const summaryKey = useRef("")

  const decisionAttempt = useRef<{
    decision: "APPROVE" | "REJECT"

    key: string
  } | null>(null)

  const transcriptRef = useRef<HTMLDivElement>(null)

  const materialsById = useMemo(
    () =>
      new Map(materials.map((material) => [material.material_id, material])),

    [materials],
  )

  useEffect(() => {
    try {
      setSavedOutcomes(loadSavedOutcomes(localStorage, userId))
    } catch {}
  }, [userId])

  useEffect(() => {
    setGoal(initialGoal)

    if (!plannerBlockId) {
      setContextReady(true)

      return
    }

    let active = true

    setContextReady(false)

    setError("")

    void api

      .getLearningPlannerContext(plannerBlockId)

      .then((context) => {
        if (!active) return

        setGoal(context.suggested_goal)

        setContextReady(true)
      })

      .catch((cause) => {
        if (active)
          setError(
            `Không thể xác minh buổi học từ Planner. ${learningError(cause)}`,
          )
      })

    return () => {
      active = false
    }
  }, [initialGoal, plannerBlockId])

  useEffect(() => {
    onActiveSessionChange?.(
      session && session.status !== "CLOSED" ? session.material_ids : null,
    )
  }, [session, onActiveSessionChange])

  async function restorePendingSummary(target: Session) {
    const key = loadSummaryKey(localStorage, userId, target.session_id)

    if (key) {
      summaryKey.current = key

      try {
        const result = await api.prepareLearningSummary(target.session_id, key)

        setSummary(result)

        setSession(result.session)

        summaryKey.current = ""

        return result
      } catch {}
    }

    const pending = await api

      .getConversationPending(target.conversation_id)

      .catch(() => null)

    const presentation = (pending?.result?.data as {
      presentation?: {
        pending_action?: {
          draft_arguments?: {
            summary?: unknown

            topics?: unknown

            duration_minutes?: unknown
          }
        }
      }
    } | null | undefined)?.presentation

    const draftArgs = presentation?.pending_action?.draft_arguments

    if (
      pending?.action_reference &&
      draftArgs &&
      typeof draftArgs.summary === "string" &&
      Array.isArray(draftArgs.topics) &&
      typeof draftArgs.duration_minutes === "number"
    ) {
      const rebuilt: DailyLearningSummaryData = {
        operation: "save_session_outcome",

        session: target,

        draft: {
          summary: draftArgs.summary,

          topics: draftArgs.topics.filter(
            (item): item is string => typeof item === "string",
          ),

          duration_minutes: draftArgs.duration_minutes,
        },

        action_reference: pending.action_reference,
      }

      setSummary(rebuilt)

      return rebuilt
    }

    return null
  }

  useEffect(() => {
    if (!isActive || session || expired) return

    let active = true

    let recovered: string | null = null

    try {
      recovered = loadLearningSessionId(localStorage, userId)
    } catch {}

    setBusy("recover")

    void (async () => {
      let sessionId: string | null = recovered

      if (!sessionId) {
        try {
          const activeSessions = await api.listLearningSessions(
            ["ACTIVE", "SUMMARY_PENDING"],

            1,
          )

          const latest = activeSessions[0]

          if (latest && new Date(latest.expires_at).getTime() > Date.now()) {
            sessionId = latest.session_id

            try {
              saveLearningSessionId(localStorage, userId, sessionId)
            } catch {}
          }
        } catch {
          return
        }
      }

      if (!sessionId || !active) return

      const data = await api.getLearningSession(sessionId)

      if (!active) return

      if (
        new Date(data.session.expires_at).getTime() <= Date.now() ||
        data.session.status === "CLOSED"
      ) {
        if (new Date(data.session.expires_at).getTime() <= Date.now()) {
          setExpired(true)
        }

        try {
          clearLearningSessionId(localStorage, userId)
        } catch {}

        return
      }

      try {
        saveLearningSessionId(localStorage, userId, data.session.session_id)
      } catch {}

      setSession(data.session)

      setTurns(data.turns)

      setGoal(data.session.goal)

      // A newer ASK starts a fresh hint ladder, so only the latest assistant turn counts.

      const last = [...data.turns]

        .reverse()

        .find((turn) => turn.role === "ASSISTANT")

      if (last?.kind === "HINT" && last.hint_level)
        setHint(applyServerHintLevel(initialHintState(), last.hint_level))

      if (data.session.status === "SUMMARY_PENDING") {
        await restorePendingSummary(data.session)
      }
    })()

      .catch((cause) => {
        if (!active) return

        if (cause instanceof ApiError && cause.status === 404) {
          setExpired(true)

          try {
            clearLearningSessionId(localStorage, userId)
          } catch {}
        } else setError(learningError(cause))
      })

      .finally(() => {
        if (active) setBusy("")
      })

    return () => {
      active = false
    }
  }, [userId, isActive, session, expired])

  useEffect(() => {
    const el = transcriptRef.current

    if (!el) return

    el.scrollTop = el.scrollHeight
  }, [turns, busy])

  async function createSession() {
    const confirmedGoal = goal.trim()

    if (!confirmedGoal) {
      setError("Hãy nhập mục tiêu hôm nay.")

      return
    }

    if (confirmedGoal.length > 1000) {
      setError("Mục tiêu không được vượt quá 1000 ký tự.")

      return
    }

    if (!selectedMaterials.length) {
      setError("Hãy chọn ít nhất một tài liệu đã sẵn sàng.")

      return
    }

    if (plannerBlockId && !contextReady) {
      setError("Chưa xác minh được buổi học từ Planner.")

      return
    }

    if (!createKey.current) createKey.current = crypto.randomUUID()

    setBusy("create")

    setError("")

    try {
      const created = await api.createLearningSession(
        confirmedGoal,

        selectedMaterials.map((material) => material.material_id),

        plannerBlockId,

        createKey.current,
      )

      setSession(created)

      setTurns([])

      setExpired(false)

      setHint(initialHintState())

      createKey.current = ""

      try {
        saveLearningSessionId(localStorage, userId, created.session_id)
      } catch {}
    } catch (cause) {
      setError(learningError(cause))
    } finally {
      setBusy("")
    }
  }

  async function submitTurn(attempt: TurnAttempt) {
    if (!session || busy) return

    setBusy("turn")

    setError("")

    setNotice("")

    try {
      const result = await api.addLearningTurn(
        session.session_id,

        attempt.kind,

        attempt.text,

        attempt.key,
      )

      setTurns((current) => [
        ...current,

        result.user_turn,

        result.assistant_turn,
      ])

      if (attempt.kind === "ASK") {
        setInput("")

        setHint(resetHintState())
      }

      if (attempt.kind === "HINT") {
        const next = applyServerHintLevel(
          hint,

          result.assistant_turn.hint_level,
        )

        setHint(next)

        if (!next.valid)
          setNotice(
            "Máy chủ trả mức gợi ý không hợp lệ; giao diện giữ mức hiện tại.",
          )
      }

      turnAttempt.current = null
    } catch (cause) {
      setError(learningError(cause))
    } finally {
      setBusy("")
    }
  }

  function ask(event: FormEvent) {
    event.preventDefault()

    const text = input.trim()

    if (!text || !session || busy) return

    turnAttempt.current = { kind: "ASK", text, key: crypto.randomUUID() }

    void submitTurn(turnAttempt.current)
  }

  function requestHint() {
    if (!session || busy || hint.exhausted) return

    turnAttempt.current = { kind: "HINT", key: crypto.randomUUID() }

    void submitTurn(turnAttempt.current)
  }

  async function prepareSummary() {
    if (!session || busy) return

    if (!summaryKey.current) summaryKey.current = crypto.randomUUID()

    try {
      saveSummaryKey(
        localStorage,

        userId,

        session.session_id,

        summaryKey.current,
      )
    } catch {}

    setBusy("summary")

    setError("")

    try {
      const result = await api.prepareLearningSummary(
        session.session_id,

        summaryKey.current,
      )

      setSummary(result)

      setSession(result.session)

      setSummaryError("")

      summaryKey.current = ""
    } catch (cause) {
      setError(learningError(cause))
    } finally {
      setBusy("")
    }
  }

  async function decide(decision: "APPROVE" | "REJECT") {
    if (!summary || busy) return

    if (decisionAttempt.current?.decision !== decision)
      decisionAttempt.current = { decision, key: crypto.randomUUID() }

    setBusy("decision")

    setSummaryError("")

    try {
      const reply = await api.decideLearningOutcome(
        summary.session.conversation_id,

        summary.action_reference,

        decision,

        decisionAttempt.current.key,
      )

      if (reply.state !== "SUCCEEDED") {
        if (reply.error?.code?.startsWith("STALE")) {
          setSummary(null)

          setSession((current) =>
            current ? { ...current, status: "ACTIVE" } : current,
          )

          setError("Bản tóm tắt đã cũ. Hãy tạo lại để xem trước khi lưu.")
        } else setSummaryError(reply.error?.message ?? reply.message)

        return
      }

      decisionAttempt.current = null

      try {
        clearSummaryKey(localStorage, userId)
      } catch {}

      setSummary(null)

      if (decision === "APPROVE") {
        setSession((current) =>
          current ? { ...current, status: "CLOSED" } : current,
        )

        setNotice(
          "Kết quả phiên học đã được lưu. Xem lại ở mục “Kết quả phiên đã lưu”.",
        )

        try {
          setSavedOutcomes(
            addSavedOutcome(localStorage, userId, {
              session_id: summary.session.session_id,

              goal: summary.session.goal,

              summary: summary.draft.summary,

              topics: summary.draft.topics,

              duration_minutes: summary.draft.duration_minutes,

              saved_at: new Date().toISOString(),
            }),
          )
        } catch {}

        try {
          clearLearningSessionId(localStorage, userId)
        } catch {}
      } else {
        setSession((current) =>
          current ? { ...current, status: "ACTIVE" } : current,
        )

        setNotice("Đã quay lại phiên học; bản nháp chưa được lưu.")
      }
    } catch (cause) {
      const message = learningError(cause)

      if (cause instanceof ApiError && cause.status === 409) {
        setSummary(null)

        setSession((current) =>
          current ? { ...current, status: "ACTIVE" } : current,
        )

        setError("Tham chiếu xác nhận đã cũ. Hãy tạo lại bản tóm tắt.")
      } else setSummaryError(message)
    } finally {
      setBusy("")
    }
  }

  function newSession() {
    setSession(null)

    setTurns([])

    setHint(initialHintState())

    setExpired(false)

    setNotice("")

    setError("")

    try {
      clearLearningSessionId(localStorage, userId)
    } catch {}
  }

  const turnViews = turns.map((turn) => mapLearningTurn(turn, materialsById))

  const active = session?.status === "ACTIVE"

  return (
    <Card
      className="study-card learning-session-card"
      title="Trợ lý học tập"
      action={
        session && active ? (
          <Button
            className="secondary learning-compact-action"
            disabled={Boolean(busy) || !turns.length}
            onClick={() => void prepareSummary()}
          >
            <BookOpenCheck size={15} aria-hidden="true" />
            Kết thúc phiên học
          </Button>
        ) : undefined
      }
    >
      <div className="learning-session-body">
        {!session ? (
          <div className="learning-session-setup">
            <div className="learning-setup-heading">
              <span className="learning-hero-icon">
                <Sparkles aria-hidden="true" />
              </span>
              <div>
                <h3>Sẵn sàng học cùng bạn</h3>
                <p>
                  Chọn tài liệu và đặt mục tiêu để bắt đầu phiên học có dẫn
                  nguồn.
                </p>
              </div>
            </div>
            {expired && (
              <p className="learning-expired" role="status">
                Phiên đã hết hạn lưu (30 ngày). Hãy tạo phiên mới.
              </p>
            )}
            <label className="learning-goal-field">
              <span>Mục tiêu hôm nay</span>
              <textarea
                value={goal}
                maxLength={1000}
                rows={2}
                placeholder="Ví dụ: Hiểu cách áp dụng định lý Bayes vào bài tập"
                onChange={(event) => setGoal(event.target.value)}
              />
              <small>{goal.length}/1000 ký tự</small>
            </label>
            <div className="learning-start-row">
              <p className="learning-selected-summary">
                {selectedMaterials.length
                  ? `${selectedMaterials.length} tài liệu READY đã chọn.`
                  : "Chọn ít nhất một tài liệu READY ở bên trái."}
              </p>
              <Button
                className="primary learning-start-button"
                disabled={
                  Boolean(busy) ||
                  !contextReady ||
                  !goal.trim() ||
                  !selectedMaterials.length
                }
                onClick={() => void createSession()}
              >
                {busy === "create" || busy === "recover" ? (
                  <LoaderCircle className="learning-spin" aria-hidden="true" />
                ) : (
                  <Sparkles aria-hidden="true" />
                )}
                {busy === "recover" ? "Đang khôi phục…" : "Bắt đầu phiên học"}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <header className="learning-session-context">
              <div>
                <span>Mục tiêu hôm nay</span>
                <strong>{session.goal}</strong>
              </div>
              <span className="learning-session-status">
                <i aria-hidden="true" />
                Đang học · {session.material_ids.length} tài liệu
              </span>
            </header>
            <div
              className="learning-transcript"
              ref={transcriptRef}
              role="log"
              aria-live="polite"
              aria-label="Lịch sử phiên học"
            >
              {!turnViews.length && (
                <div className="learning-state is-empty">
                  <span className="learning-empty-icon">
                    <MessageSquareText aria-hidden="true" />
                  </span>
                  <strong>Hãy đặt câu hỏi đầu tiên</strong>
                  <span>
                    Câu trả lời có căn cứ sẽ kèm trích dẫn ngay bên dưới.
                  </span>
                  <div className="learning-question-suggestions">
                    {exampleQuestions.map((question) => (
                      <button
                        key={question}
                        type="button"
                        onClick={() => setInput(question)}
                      >
                        {question}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {turnViews.map((turn) => (
                <article
                  key={turn.turn_id}
                  className={`learning-bubble is-${turn.role.toLocaleLowerCase()} ${
                    turn.kind === "HINT" ? "is-hint" : ""
                  } ${turn.supported === false ? "is-unsupported" : ""}`}
                >
                  <span className="learning-bubble-label">
                    {turn.role === "USER"
                      ? "Bạn"
                      : turn.kind === "HINT"
                        ? `Gợi ý mức ${turn.hint_level}`
                        : "Trợ lý học tập"}
                  </span>
                  {turn.supported === false ? (
                    <div className="learning-unsupported">
                      <CircleAlert size={17} aria-hidden="true" />
                      <div>
                        <strong>
                          Tài liệu hiện có chưa đủ căn cứ để trả lời.
                        </strong>
                        <p>
                          {unsupportedTurnDetail(turn.content) ??
                            "Hãy chọn thêm tài liệu liên quan hoặc đặt câu hỏi bám sát nội dung trong tài liệu đã chọn."}
                        </p>
                      </div>
                    </div>
                  ) : turn.role === "ASSISTANT" ? (
                    <LearningMessageContent content={turn.content} />
                  ) : (
                    <p>{turn.content}</p>
                  )}
                  {turn.citations.length > 0 && (
                    <div
                      className="learning-citations"
                      aria-label="Nguồn trích dẫn"
                    >
                      {turn.citations.map((citation) => (
                        <CitationChip
                          key={`${citation.chunk_id}-${citation.page}`}
                          citation={citation}
                        />
                      ))}
                    </div>
                  )}
                </article>
              ))}
              {busy === "turn" && (
                <div
                  className="learning-bubble is-assistant is-loading"
                  role="status"
                >
                  <LoaderCircle className="learning-spin" aria-hidden="true" />
                  Đang xử lý dựa trên tài liệu…
                </div>
              )}
            </div>
            {active ? (
              <form className="learning-composer" onSubmit={ask}>
                <div className="learning-composer-box">
                  <label className="sr-only" htmlFor="learning-question">
                    Câu hỏi cho trợ lý học tập
                  </label>
                  <textarea
                    id="learning-question"
                    value={input}
                    maxLength={4000}
                    rows={1}
                    placeholder="Hỏi về tài liệu của bạn…"
                    disabled={Boolean(busy)}
                    onChange={(event) => {
                      setInput(event.target.value)

                      event.currentTarget.style.height = "auto"

                      event.currentTarget.style.height =
                        String(
                          Math.min(event.currentTarget.scrollHeight, 128),
                        ) + "px"
                    }}
                    onKeyDown={(event) => {
                      if (
                        event.key === "Enter" &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing
                      ) {
                        event.preventDefault()

                        event.currentTarget.form?.requestSubmit()
                      }
                    }}
                  />
                  <div className="learning-composer-actions">
                    <Button
                      className="secondary"
                      type="button"
                      disabled={
                        Boolean(busy) || hint.exhausted || !turns.length
                      }
                      onClick={requestHint}
                    >
                      <Lightbulb size={16} aria-hidden="true" />
                      {hintButtonLabel(hint)}
                    </Button>
                    <Button
                      className="primary learning-send-button"
                      type="submit"
                      disabled={Boolean(busy) || !input.trim()}
                    >
                      <ArrowUp size={16} strokeWidth={2.4} aria-hidden="true" />
                      <span>Gửi</span>
                    </Button>
                  </div>
                </div>
                <small>Enter để gửi · Shift+Enter để xuống dòng</small>
              </form>
            ) : session.status === "SUMMARY_PENDING" ? (
              <div className="learning-closed-state">
                <span>Đang chờ xác nhận lưu kết quả phiên học.</span>
                <Button
                  className="secondary"
                  disabled={Boolean(busy)}
                  onClick={() => void restorePendingSummary(session)}
                >
                  <BookOpenCheck size={15} aria-hidden="true" />
                  Mở lại tóm tắt
                </Button>
              </div>
            ) : (
              <div className="learning-closed-state">
                <span>Phiên học đã kết thúc.</span>
                <Button className="secondary" onClick={newSession}>
                  <RotateCcw size={15} aria-hidden="true" />
                  Tạo phiên mới
                </Button>
              </div>
            )}
          </>
        )}
        {(!session || session.status === "CLOSED") &&
          savedOutcomes.length > 0 && <SavedOutcomes items={savedOutcomes} />}
        {(error || notice) && (
          <div
            className={`learning-session-message ${
              error ? "is-error" : "is-success"
            }`}
            role={error ? "alert" : "status"}
          >
            <span>{error || notice}</span>
            {error && turnAttempt.current && (
              <button
                type="button"
                disabled={Boolean(busy)}
                onClick={() => void submitTurn(turnAttempt.current!)}
              >
                Thử lại
              </button>
            )}
          </div>
        )}
      </div>
      {summary && (
        <SessionSummaryModal
          summary={summary}
          busy={busy === "decision"}
          error={summaryError}
          close={() => void decide("REJECT")}
          decide={(decision) => void decide(decision)}
        />
      )}
    </Card>
  )
}
