import type { ReactNode } from "react"
import { ChevronLeft, ChevronRight, Eye, EyeOff } from "lucide-react"
import Button from "../../components/ui/Button"
import MathText from "../../components/ui/MathText"

import { referencedSources } from "./assessmentWorkflow"
import type { MaterialChunk, QuestionDraft } from "../../api/types"

type Props = {
  draft: QuestionDraft
  drafts: QuestionDraft[]
  reviewIndex: number
  filename: string
  chunks: MaterialChunk[]
  answerRevealed: boolean
  onToggleReveal: () => void
  onSelectIndex: (index: number) => void
  decisionActions: ReactNode
}

/**
 * Renders a generated DRAFT question batch for review.
 * Answers and explanations remain hidden by default behind an explicit toggle
 * so learners can inspect question stems and source citations without spoilers.
 */
export default function DraftQuestionReview({
  draft,
  drafts,
  reviewIndex,
  filename,
  chunks,
  answerRevealed,
  onToggleReveal,
  onSelectIndex,
  decisionActions,
}: Props) {
  return (
    <section className="assessment-review" aria-label="Duyệt câu hỏi nháp">
      <div className="assessment-review-toolbar">
        <span>
          Nháp {reviewIndex + 1}/{drafts.length}
        </span>
        <span className="assessment-status is-draft">DRAFT</span>
      </div>
      <h3>
        <MathText text={draft.stem} />
      </h3>
      <div className="assessment-review-options">
        {draft.options.map((option) => (
          <div
            key={option.option_id}
            className={
              answerRevealed && option.option_id === draft.answer_key
                ? "is-answer"
                : ""
            }
          >
            <span>{option.option_id}</span>
            <p>
              <MathText text={option.text} />
            </p>
          </div>
        ))}
      </div>
      <div className="assessment-evidence-grid">
        <div className="assessment-verification-card">
          <strong>Kiểm chứng đáp án &amp; giải thích</strong>
          {answerRevealed ? (
            <>
              <p className="assessment-answer-reveal">
                Đáp án đề xuất: {draft.answer_key}
              </p>
              <p>
                {draft.explanation ? (
                  <MathText text={draft.explanation} />
                ) : (
                  "Chưa có giải thích."
                )}
              </p>
            </>
          ) : (
            <p>
              Đáp án và giải thích đang ẩn mặc định để không làm lộ đáp án khi
              bạn muốn tự làm bài sau khi xác nhận.
            </p>
          )}
          <Button
            className="secondary assessment-reveal-toggle"
            type="button"
            aria-expanded={answerRevealed}
            onClick={onToggleReveal}
          >
            {answerRevealed ? (
              <>
                <EyeOff size={16} aria-hidden="true" />
                Ẩn đáp án
              </>
            ) : (
              <>
                <Eye size={16} aria-hidden="true" />
                Hiện đáp án để kiểm chứng
              </>
            )}
          </Button>
        </div>
        <div className="assessment-source-list">
          <strong>Nguồn đối chiếu</strong>
          {referencedSources(draft, chunks).map(({ chunkId, chunk }) => (
            <details key={chunkId}>
              <summary>
                {chunk
                  ? `${filename} · trang ${chunk.page}, đoạn ${chunk.chunk_index + 1}`
                  : `Không tìm thấy đoạn nguồn ${chunkId}`}
              </summary>
              {chunk ? (
                <p>{chunk.text}</p>
              ) : (
                <p>
                  Máy chủ không trả về nội dung cho mã nguồn này. Không có văn
                  bản thay thế được tạo.
                </p>
              )}
            </details>
          ))}
        </div>
      </div>
      <div className="assessment-review-navigation">
        <Button
          className="secondary"
          onClick={() => onSelectIndex(Math.max(0, reviewIndex - 1))}
          disabled={reviewIndex === 0}
        >
          <ChevronLeft size={16} aria-hidden="true" />
          Câu trước
        </Button>
        <div className="assessment-dots" aria-hidden="true">
          {drafts.map((item, index) => (
            <span
              key={item.question_id}
              className={index === reviewIndex ? "is-active" : ""}
            />
          ))}
        </div>
        <Button
          className="secondary"
          onClick={() =>
            onSelectIndex(Math.min(drafts.length - 1, reviewIndex + 1))
          }
          disabled={reviewIndex === drafts.length - 1}
        >
          Câu sau
          <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
      {decisionActions}
    </section>
  )
}
