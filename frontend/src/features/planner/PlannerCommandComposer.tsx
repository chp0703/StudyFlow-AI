import {
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type RefObject,
} from "react"

import { ArrowUp, LoaderCircle } from "lucide-react"

import Button from "../../components/ui/Button"

import type { PlannerFeedback } from "./usePlanner"

import type { PlannerClarification } from "./clarification"

import PlannerClarificationPopup from "./PlannerClarificationPopup"

import { composerKeyAction } from "./composerKeyboard"

import { resizePlannerComposer } from "./composerTextarea"

export default function PlannerCommandComposer({
  input,

  setInput,

  send,

  busy,

  apiMode,

  feedback,

  clarification = null,

  onDismissClarification,

  onSubmitClarification,

  textareaRef,
}: {
  input: string

  setInput: (value: string) => void

  send: (color?: string) => void

  busy: boolean

  apiMode: boolean

  feedback: PlannerFeedback | null

  clarification?: PlannerClarification | null

  onDismissClarification?: () => void

  onSubmitClarification?: (followUpText: string) => void

  textareaRef: RefObject<HTMLTextAreaElement | null>
}) {
  const composing = useRef(false)
  const anchorRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (textareaRef.current) resizePlannerComposer(textareaRef.current)
  }, [input, textareaRef])

  const submit = () => {
    if (!input.trim() || input.length > 8000 || busy) return

    send()
  }

  const keyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    const action = composerKeyAction({
      key: event.key,

      shiftKey: event.shiftKey,

      isComposing: composing.current || event.nativeEvent.isComposing,

      busy,

      hasText: Boolean(input.trim()),
    })

    if (action === "submit") {
      event.preventDefault()

      submit()
    } else if (action === "collapse") {
      event.preventDefault()

      event.currentTarget.blur()
    }
  }

  return (
    <div className="planner-command" ref={anchorRef}>
      <form
        className="planner-command-form"
        onSubmit={(event) => {
          event.preventDefault()

          submit()
        }}
      >
        <label className="sr-only" htmlFor="planner-command-input">
          Điều chỉnh lịch bằng lệnh
        </label>
        <div className="planner-command-input-row">
          <textarea
            id="planner-command-input"
            ref={textareaRef}
            value={input}
            rows={1}
            maxLength={8000}
            placeholder="Bạn muốn điều chỉnh lịch thế nào?"
            aria-describedby={feedback ? "planner-command-feedback" : undefined}
            disabled={busy}
            onChange={(event) => setInput(event.target.value)}
            onCompositionStart={() => {
              composing.current = true
            }}
            onCompositionEnd={() => {
              composing.current = false
            }}
            onKeyDown={keyDown}
          />
          <Button
            className="primary planner-command-send"
            type="submit"
            aria-label={busy ? "Đang gửi yêu cầu" : "Gửi yêu cầu"}
            disabled={!input.trim() || input.length > 8000 || busy}
          >
            {busy ? (
              <LoaderCircle
                className="planner-command-spinner"
                size={18}
                aria-hidden="true"
              />
            ) : (
              <ArrowUp size={18} strokeWidth={2.4} aria-hidden="true" />
            )}
          </Button>
        </div>
      </form>
      {clarification && onDismissClarification && onSubmitClarification && (
        <PlannerClarificationPopup
          clarification={clarification}
          busy={busy}
          anchorRef={anchorRef}
          onDismiss={onDismissClarification}
          onSubmit={onSubmitClarification}
        />
      )}
    </div>
  )
}
