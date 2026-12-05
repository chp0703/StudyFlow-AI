import { useState, type ReactNode, type RefObject } from "react"

import {
  ArrowRight,
  Check,
  Eye,
  EyeOff,
  FileText,
  Sparkles,
  X,
} from "lucide-react"

import type {
  ApprovalStatus,
  AssistantScenario,
  ChatMessage,
} from "../../types/assistant"

type Props = {
  apiEnabled: boolean

  thinking: boolean

  messages: ChatMessage[]

  transcriptRef: RefObject<HTMLDivElement | null>

  shouldScroll: RefObject<boolean>

  activeClarification: string | null | undefined

  clarificationForm: (
    scenario: AssistantScenario,

    entry: ChatMessage,
  ) => ReactNode

  renderApiClarification?: (entry: ChatMessage) => ReactNode

  onOpenPlanner: () => void

  decide: (id: string, status: ApprovalStatus) => void
}

function isQuizVerificationDetail(label: string) {
  return (
    label.startsWith("Đáp án đề xuất câu ") ||
    label.startsWith("Giải thích câu ")
  )
}

export default function ChatTranscript({
  apiEnabled,

  thinking,

  messages,

  transcriptRef,

  shouldScroll,

  activeClarification,

  clarificationForm,

  renderApiClarification,

  onOpenPlanner,

  decide,
}: Props) {
  const [revealedProposalIds, setRevealedProposalIds] =
    useState<Record<string, boolean>>({})

  return (
    <div
      className="assistant-transcript"
      ref={transcriptRef}
      onScroll={(event) => {
        const element = event.currentTarget

        shouldScroll.current =
          element.scrollHeight - element.scrollTop - element.clientHeight < 96
      }}
      role="log"
      aria-label="Cuộc trò chuyện"
      aria-live="polite"
    >
      <div className="assistant-thread">
        {messages.map((entry) => (
          <article
            key={entry.id}
            className={`assistant-message ${
              entry.role === "user" ? "from-user" : "from-assistant"
            }`}
          >
            {entry.role === "assistant" && (
              <div className="assistant-avatar" aria-hidden="true">
                <Sparkles size={16} />
              </div>
            )}
            <div className="assistant-message-body">
              <span className="assistant-sender">
                {entry.role === "user"
                  ? "Bạn"
                  : apiEnabled
                    ? "StudyFlow"
                    : "StudyFlow · Bản mẫu"}
              </span>
              <div className="assistant-bubble">
                {entry.category !== "MESSAGE" && (
                  <span
                    className={`assistant-state assistant-state-${entry.category.toLowerCase()}`}
                  >
                    {entry.category === "CLARIFICATION"
                      ? "Cần thêm thông tin"
                      : entry.category === "PROPOSAL"
                        ? entry.proposal?.status === "awaiting_approval"
                          ? "Chờ xác nhận"
                          : entry.proposal?.status === "approved"
                            ? "Đã xác nhận"
                            : entry.proposal?.status === "demo_acknowledged"
                              ? "Đã xác nhận (bản mẫu)"
                              : entry.proposal?.status === "cancelled"
                                ? "Đã hủy"
                                : entry.proposal?.status === "stale"
                                  ? "Không còn hiệu lực"
                                  : "Cần xem lại"
                        : entry.category === "UNSUPPORTED"
                          ? "Chưa hỗ trợ"
                          : "Có lỗi"}
                  </span>
                )}
                {entry.attachments && entry.attachments.length > 0 && (
                  <div className="assistant-message-attachments">
                    {entry.attachments.map((att) => (
                      <div key={att.id} className="assistant-attachment-card">
                        {att.type === "image" && att.dataUrl ? (
                          <img
                            src={att.dataUrl}
                            alt={att.name}
                            className="assistant-attachment-img-preview"
                          />
                        ) : (
                          <>
                            <FileText size={16} aria-hidden="true" />
                            <span
                              className="assistant-attachment-name"
                              title={att.name}
                            >
                              {att.name}
                            </span>
                            <span className="assistant-attachment-size">
                              {att.size}
                            </span>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                )}
                <p>{entry.text}</p>
                {entry.category === "CLARIFICATION" &&
                  entry.id === activeClarification &&
                  (entry.scenario
                    ? clarificationForm(entry.scenario, entry)
                    : entry.clarification
                      ? renderApiClarification?.(entry)
                      : null)}
                {entry.scenario === "view" && (
                  <button
                    className="button secondary assistant-inline-action"
                    type="button"
                    onClick={onOpenPlanner}
                  >
                    Mở trang Lập kế hoạch{" "}
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                )}
                {entry.proposal &&
                  (() => {
                  const hasVerificationDetails = entry.proposal.details.some(
                    (detail) => isQuizVerificationDetail(detail.label),
                  )
                  const verificationRevealed = Boolean(
                    revealedProposalIds[entry.id],
                  )
                  const visibleDetails =
                    hasVerificationDetails && !verificationRevealed
                      ? entry.proposal.details.filter(
                          (detail) => !isQuizVerificationDetail(detail.label),
                        )
                      : entry.proposal.details
                  return (
                    <div className="assistant-proposal">
                      <h3>{entry.proposal.title}</h3>
                      <dl>
                        {visibleDetails.map((detail) => (
                          <div key={detail.label}>
                            <dt>{detail.label}</dt>
                            <dd>{detail.value}</dd>
                          </div>
                        ))}
                      </dl>
                      {hasVerificationDetails && (
                        <div className="assistant-proposal-verify">
                          <button
                            className="button secondary"
                            type="button"
                            aria-expanded={verificationRevealed}
                            onClick={() =>
                              setRevealedProposalIds((prev) => ({
                                ...prev,
                                [entry.id]: !prev[entry.id],
                              }))
                            }
                          >
                            {verificationRevealed ? (
                              <>
                                  <EyeOff size={16} aria-hidden="true" /> Ẩn đáp
                                  án
                              </>
                            ) : (
                              <>
                                  <Eye size={16} aria-hidden="true" /> Hiện đáp
                                  án để kiểm chứng
                              </>
                            )}
                          </button>
                        </div>
                      )}
                      {entry.proposal.caveat && (
                        <p className="assistant-caveat">
                          {entry.proposal.caveat}
                        </p>
                      )}
                      {entry.proposal.approvalError && (
                        <p className="assistant-caveat" role="alert">
                          {entry.proposal.approvalError}
                        </p>
                      )}
                      {entry.proposal.status === "awaiting_approval" ? (
                        <div className="assistant-proposal-actions">
                          <button
                            className="button primary"
                            type="button"
                            disabled={
                                thinking ||
                                Boolean(entry.proposal.approvalError)
                              }
                              onClick={() =>
                                decide(entry.id, "demo_acknowledged")
                            }
                          >
                            <Check size={16} aria-hidden="true" />{" "}
                            {entry.proposal.reference
                              ? "Xác nhận"
                              : "Xác nhận bản mẫu"}
                          </button>
                          <button
                            className="button secondary"
                            type="button"
                            disabled={thinking}
                            onClick={() => decide(entry.id, "cancelled")}
                          >
                            <X size={16} aria-hidden="true" /> Hủy
                          </button>
                        </div>
                      ) : entry.proposal.status === "review_required" ? (
                        <div className="assistant-review">
                          <p role="status">
                              Bản nháp được khôi phục sau khi tải lại. Hãy xem
                              lại trước khi xác nhận
                              {entry.proposal.reference ? "" : " trong bản mẫu"}
                              ; chưa có thao tác nào được thực hiện.
                          </p>
                          <button
                            className="button secondary"
                            type="button"
                              onClick={() =>
                                decide(entry.id, "awaiting_approval")
                              }
                            disabled={thinking}
                          >
                            Xem lại bản nháp
                          </button>
                        </div>
                      ) : (
                        <p className="assistant-result" role="status">
                          {entry.proposal.status === "cancelled"
                            ? "Đã hủy bản nháp. Không có thay đổi nào được lưu."
                            : entry.proposal.status === "stale"
                              ? "Bản nháp này không còn hiệu lực, có thể đã được xác nhận hoặc hủy ở tab khác. Hãy kiểm tra Công việc và Lịch trước khi tạo lại."
                              : entry.proposal.status === "approved"
                                ? "Đã xác nhận và lưu vào tài khoản."
                                : "Đã ghi nhận xác nhận trong bản mẫu. Chưa gửi đến backend và chưa lưu thay đổi."}
                        </p>
                      )}
                    </div>
                  )
                })()}
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}
