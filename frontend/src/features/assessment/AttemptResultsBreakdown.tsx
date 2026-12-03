import { useState } from "react"
import Button from "../../components/ui/Button"
import Card from "../../components/ui/Card"
import {
  filterQuizReviewItems,
  quizAttemptReviewItems,
  referencedSources,
  type QuizReviewFilter,
  type QuizReviewStatus,
} from "./assessmentWorkflow"
import type {
  MaterialChunk,
  QuestionDraft,
  QuizAttemptSubmissionData,
} from "../../api/types"

const STATUS_LABELS: Record<QuizReviewStatus, string> = {
  correct: "Đúng",
  incorrect: "Sai",
  omitted: "Bỏ qua",
  invalid: "Không hợp lệ",
}

type Props = {
  result: QuizAttemptSubmissionData
  questions: QuestionDraft[]
  filename: string
  chunks: MaterialChunk[]
}

/**
 * Displays per-question graded results (correct, wrong, or omitted),
 * selected vs answer-key comparison, explanations, and source references.
 */
export default function AttemptResultsBreakdown({
  result,
  questions,
  filename,
  chunks,
}: Props) {
  const [filter, setFilter] = useState<QuizReviewFilter>("all")
  const items = quizAttemptReviewItems(result, questions)
  const visible = filterQuizReviewItems(items, filter)

  const filters: { id: QuizReviewFilter; label: string; count: number }[] = [
    { id: "all", label: "Tất cả", count: items.length },
    {
      id: "incorrect",
      label: "Câu sai",
      count: result.attempt.incorrect_count,
    },
    { id: "correct", label: "Câu đúng", count: result.attempt.correct_count },
    {
      id: "omitted",
      label: "Bỏ qua",
      count: filterQuizReviewItems(items, "omitted").length,
    },
  ]

  return (
    <Card className="study-card assessment-panel">
      <div className="assessment-section-heading is-row">
        <div>
          <span className="assessment-kicker">Xem lại đáp án</span>
          <h2>Chi tiết bài làm</h2>
          <p>
            So sánh lựa chọn của bạn với đáp án chuẩn và giải thích theo tài
            liệu nguồn.
          </p>
        </div>
        <div
          className="assessment-review-filters"
          role="tablist"
          aria-label="Lọc câu trả lời"
        >
          {filters.map((tab) => (
            <Button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={filter === tab.id}
              className={filter === tab.id ? "primary" : "secondary"}
              onClick={() => setFilter(tab.id)}
            >
              {tab.label} ({tab.count})
            </Button>
          ))}
        </div>
      </div>

      {visible.length ? (
        <div className="assessment-review-breakdown">
          {visible.map((item) => (
            <article
              key={item.questionId}
              className={`assessment-review-item is-${item.status}`}
            >
              <div className="assessment-review-toolbar">
                <span>
                  Câu {item.index}
                  {item.topic ? ` · ${item.topic}` : ""}
                </span>
                <span className={`assessment-status is-${item.status}`}>
                  {STATUS_LABELS[item.status]}
                </span>
              </div>
              <h3>{item.stem}</h3>
              {item.options.length > 0 && (
                <div className="assessment-review-options">
                  {item.options.map((option) => {
                    const isCorrectOpt = option.option_id === item.correctOptionId
                    const isWrongSelected =
                      item.status === "incorrect" &&
                      option.option_id === item.selectedOptionId
                    const cls = isCorrectOpt
                      ? "is-answer"
                      : isWrongSelected
                        ? "is-wrong"
                        : ""
                    return (
                      <div key={option.option_id} className={cls}>
                        <span>{option.option_id}</span>
                        <p>{option.text}</p>
                      </div>
                    )
                  })}
                </div>
              )}
              <div className="assessment-evidence-grid">
                <div>
                  <strong>Đối chiếu câu trả lời</strong>
                  <p className="assessment-answer-summary">
                    {item.selectedOptionId
                      ? `Bạn chọn: ${item.selectedOptionId}${item.selectedOptionText ? ` (${item.selectedOptionText})` : ""}`
                      : "Bạn đã bỏ qua câu này."}
                    {item.correctOptionId
                      ? ` · Đáp án đúng: ${item.correctOptionId}${item.correctOptionText ? ` (${item.correctOptionText})` : ""}`
                      : ""}
                  </p>
                  <strong>Giải thích</strong>
                  <p>{item.explanation || "Chưa có giải thích."}</p>
                </div>
                {item.sourceChunkIds.length > 0 && (
                  <div className="assessment-source-list">
                    <strong>Nguồn đối chiếu</strong>
                    {referencedSources(
                      { source_chunk_ids: item.sourceChunkIds },
                      chunks,
                    ).map(({ chunkId, chunk }) => (
                      <details key={chunkId}>
                        <summary>
                          {chunk
                            ? `${filename} · trang ${chunk.page}, đoạn ${chunk.chunk_index + 1}`
                            : `Đoạn nguồn ${chunkId}`}
                        </summary>
                        {chunk && <p>{chunk.text}</p>}
                      </details>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <p className="assessment-help">
          Không có câu nào trong nhóm lọc này.
        </p>
      )}
    </Card>
  )
}
