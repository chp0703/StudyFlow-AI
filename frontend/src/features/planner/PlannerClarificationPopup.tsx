import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type FormEvent,
  type RefObject,
} from "react"
import { createPortal } from "react-dom"

import { Send, Sparkles, X } from "lucide-react"
import Button from "../../components/ui/Button"
import DateInput from "../../components/ui/DateInput"
import { TimeInput } from "../../components/ui/TimeInput"

import {
  createClarificationDraft,
  formatClarificationFollowUp,
  isTaskClarification,
  usesDeadlineDatetime,
  type ClarificationDraftValues,
  type PlannerClarification,
} from "./clarification"
import TaskClarificationFields from "./TaskClarificationFields"

const FIELD_LABELS: Record<string, string> = {
  date: "Ngày áp dụng",
  start_time: "Giờ bắt đầu",
  end_time: "Giờ kết thúc",
  intent: "Yêu cầu của bạn",
}

type PopupPosition = { top: number; left: number }

export default function PlannerClarificationPopup({
  clarification,
  busy,

  anchorRef,

  onDismiss,
  onSubmit,
}: {
  clarification: PlannerClarification
  busy: boolean

  anchorRef?: RefObject<HTMLElement | null>

  onDismiss: () => void
  onSubmit: (followUpText: string) => void
}) {
  const titleId = useId()

  const popupRef = useRef<HTMLElement>(null)
  const formRef = useRef<HTMLFormElement>(null)
  const [position, setPosition] = useState<PopupPosition | null>(null)

  const [values, setValues] = useState<ClarificationDraftValues>(() =>
    createClarificationDraft(
      clarification.questions,
      clarification.originalPrompt,
      undefined,
      clarification.slots,
    ),
  )
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setValues(
      createClarificationDraft(
        clarification.questions,
        clarification.originalPrompt,
        undefined,
        clarification.slots,
      ),
    )
    setError(null)
    requestAnimationFrame(() => {
      const firstInput =
        formRef.current?.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>(
          "input, select, textarea",
        )
      firstInput?.focus()
    })
  }, [clarification])

  const setField = (key: string, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }))
    if (error) setError(null)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (busy) return
    const formatted = formatClarificationFollowUp(clarification, values)
    if (!formatted.ok) {
      setError(formatted.error)
      return
    }
    onSubmit(formatted.text)
  }

  const missingFields = new Set(clarification.questions.map((q) => q.field))
  const isTaskForm = isTaskClarification(clarification.questions)

  useLayoutEffect(() => {
    const updatePosition = () => {
      if (typeof window === "undefined") return
      if (window.innerWidth <= 800 || !anchorRef?.current) {
        setPosition(null)
        return
      }
      const anchorRect = anchorRef.current.getBoundingClientRect()
      const popupEl = popupRef.current
      const popupWidth = popupEl?.offsetWidth || (isTaskForm ? 420 : 360)
      const popupHeight = popupEl?.offsetHeight || 480
      const left = Math.max(
        16,
        Math.min(anchorRect.right + 12, window.innerWidth - popupWidth - 16),
      )
      const top = Math.max(
        16,
        Math.min(anchorRect.top, window.innerHeight - popupHeight - 12),
      )
      setPosition({ top, left })
    }

    updatePosition()
    window.addEventListener("resize", updatePosition)
    return () => window.removeEventListener("resize", updatePosition)
  }, [anchorRef, clarification, isTaskForm])

  const useDeadlineDatetime = usesDeadlineDatetime(
    clarification.questions,
    clarification.slots,
  )

  const popup = (
    <section
      ref={popupRef}
      className={`planner-clarification-popup${
        isTaskForm ? " is-task-form" : ""
      }`}
      style={
        position
          ? {
              top: `${position.top}px`,
              left: `${position.left}px`,
              right: "auto",
            }
          : undefined
      }
      role="dialog"
      aria-modal="false"
      aria-labelledby={titleId}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.stopPropagation()
          onDismiss()
        }
      }}
    >
      <div className="planner-clarification-head">
        <div className="planner-clarification-title-wrap">
          <Sparkles size={16} aria-hidden="true" />
          <h3 id={titleId} className="planner-clarification-title">
            {isTaskForm ? "Chi tiết công việc" : "Bổ sung thông tin còn thiếu"}
          </h3>
        </div>
        <button
          type="button"
          className="planner-clarification-close"
          onClick={onDismiss}
          aria-label="Đóng hộp thoại bổ sung thông tin"
        >
          <X size={16} aria-hidden="true" />
        </button>
      </div>

      <form
        ref={formRef}
        className="planner-clarification-form"
        onSubmit={handleSubmit}
        noValidate
      >
        {isTaskForm ? (
          <TaskClarificationFields
            idPrefix="planner-clarify"
            values={values}
            setField={setField}
            missingFields={missingFields}
            useDeadlineDatetime={useDeadlineDatetime}
            busy={busy}
          />
        ) : (
          <div className="planner-clarification-fields">
            {clarification.questions.map((q) => {
              const label = FIELD_LABELS[q.field] ?? q.message
              const fieldId = `planner-clarify-${q.field}`

              if (q.field === "date") {
                return (
                  <label
                    key={q.field}
                    htmlFor={fieldId}
                    className="planner-clarification-field"
                  >
                    <span className="planner-clarification-label">{label}</span>
                    <DateInput
                      id={fieldId}
                      value={values[q.field] ?? ""}
                      disabled={busy}
                      onChange={(isoDate) => setField(q.field, isoDate)}
                    />
                  </label>
                )
              }

              if (q.field === "start_time" || q.field === "end_time") {
                return (
                  <label
                    key={q.field}
                    htmlFor={fieldId}
                    className="planner-clarification-field"
                  >
                    <span className="planner-clarification-label">{label}</span>
                    <TimeInput
                      id={fieldId}
                      value={values[q.field] ?? ""}
                      disabled={busy}
                      onChange={(hhMm) => setField(q.field, hhMm)}
                    />
                  </label>
                )
              }

              return (
                <div key={q.field} className="planner-clarification-field">
                  <label
                    htmlFor={fieldId}
                    className="planner-clarification-label"
                  >
                    {label}
                  </label>
                  {q.choices.length > 0 && (
                    <div className="planner-clarification-choices">
                      {q.choices.map((choice) => (
                        <button
                          key={choice.value}
                          type="button"
                          className={`planner-clarification-choice${
                            values[q.field] === choice.value
                              ? " is-selected"
                              : ""
                          }`}
                          disabled={busy}
                          onClick={() => setField(q.field, choice.value)}
                        >
                          {choice.label}
                        </button>
                      ))}
                    </div>
                  )}
                  <input
                    id={fieldId}
                    type="text"
                    placeholder={q.message}
                    value={values[q.field] ?? ""}
                    disabled={busy}
                    onChange={(e) => setField(q.field, e.target.value)}
                  />
                </div>
              )
            })}
          </div>
        )}

        {error && (
          <p className="planner-clarification-error" role="alert">
            {error}
          </p>
        )}

        <div className="planner-clarification-actions">
          <Button
            className="secondary"
            type="button"
            onClick={onDismiss}
            disabled={busy}
          >
            Hủy
          </Button>
          <Button type="submit" className="primary" disabled={busy}>
            <Send size={14} aria-hidden="true" />
            Tiếp tục
          </Button>
        </div>
      </form>
    </section>
  )

  return typeof document !== "undefined"
    ? createPortal(popup, document.body)
    : popup
}
