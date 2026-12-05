import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import type { MaterialChunk, QuestionDraft } from "../../api/types.ts"

const questions: QuestionDraft[] = [
  {
    assessment_version: "1.0.0",
    question_id: "q-1",
    user_id: "u-1",
    conversation_id: "c-1",
    material_id: "m-1",
    version: 1,
    topic: "MMT",
    question_type: "MCQ",
    stem: "IPv4 có độ dài bao nhiêu bit?",
    options: [
      { option_id: "A", text: "16 bit" },
      { option_id: "B", text: "32 bit" },
    ],
    answer_key: "B",
    explanation: "4 bytes = 32 bits (trang 8).",
    source_chunk_ids: ["ch-8"],
    status: "VERIFIED",
    model: "deepseek-chat",
    prompt_version: "1.0.0",
    verified_at: "2026-12-02T00:00:00Z",
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  },
  {
    assessment_version: "1.0.0",
    question_id: "q-2",
    user_id: "u-1",
    conversation_id: "c-1",
    material_id: "m-1",
    version: 1,
    topic: "MMT",
    question_type: "MCQ",
    stem: "Địa chỉ broadcast đặt bit Host thành mấy?",
    options: [
      { option_id: "A", text: "Toàn số 1" },
      { option_id: "B", text: "Toàn số 0" },
    ],
    answer_key: "A",
    explanation: "Host ID bật lên 1 (trang 14).",
    source_chunk_ids: ["ch-8"],
    status: "VERIFIED",
    model: "deepseek-chat",
    prompt_version: "1.0.0",
    verified_at: "2026-12-02T00:00:00Z",
    created_at: "2026-12-02T00:00:00Z",
    updated_at: "2026-12-02T00:00:00Z",
  },
]

const chunks: MaterialChunk[] = [
  {
    chunk_id: "ch-8",
    material_id: "m-1",
    user_id: "u-1",
    page: 8,
    topic: "MMT",
    chunk_index: 0,
    text: "Địa chỉ IPv4 dài 32 bits.",
    created_at: "2026-12-02T00:00:00Z",
  },
]

test("AttemptResultsBreakdown renders correct, wrong, explanations, and answer comparison", async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  })
  try {
    const { default: AttemptResultsBreakdown } = await server.ssrLoadModule(
      "/src/features/assessment/AttemptResultsBreakdown.tsx",
    )
    const html = renderToStaticMarkup(
      createElement(AttemptResultsBreakdown, {
        result: {
          attempt: {
            assessment_version: "1.0.0",
            attempt_id: "att-1",
            user_id: "u-1",
            material_id: "m-1",
            origin: "MANUAL",
            session_outcome_id: null,
            status: "SUBMITTED",
            question_ids: ["q-1", "q-2"],
            total_questions: 2,
            valid_response_count: 2,
            correct_count: 1,
            incorrect_count: 1,
            omitted_count: 0,
            score_percent: 50,
            started_at: "2026-12-02T00:00:00Z",
            submitted_at: "2026-12-02T00:05:00Z",
            created_at: "2026-12-02T00:00:00Z",
            updated_at: "2026-12-02T00:05:00Z",
          },
          responses: [
            {
              response_id: "r-1",
              attempt_id: "att-1",
              question_id: "q-1",
              user_id: "u-1",
              selected_option_id: "B",
              validity: "VALID",
              is_correct: true,
              graded_at: "2026-12-02T00:05:00Z",
              created_at: "2026-12-02T00:01:00Z",
              updated_at: "2026-12-02T00:05:00Z",
            },
            {
              response_id: "r-2",
              attempt_id: "att-1",
              question_id: "q-2",
              user_id: "u-1",
              selected_option_id: "B",
              validity: "VALID",
              is_correct: false,
              graded_at: "2026-12-02T00:05:00Z",
              created_at: "2026-12-02T00:02:00Z",
              updated_at: "2026-12-02T00:05:00Z",
            },
          ],
        },
        questions,
        filename: "Dia_chi_IPv4.pdf",
        chunks,
      }),
    )

    assert.match(html, /Chi tiết bài làm/)
    assert.match(html, /Câu sai \(1\)/)
    assert.match(html, /Câu đúng \(1\)/)
    assert.match(html, /is-incorrect/)
    assert.match(html, /is-wrong/)

    assert.match(
      html,
      /Bạn chọn: B \(Toàn số 0\) · Đáp án đúng: A \(Toàn số 1\)/,
    )

    assert.match(html, /Host ID bật lên 1 \(trang 14\)/)
  } finally {
    await server.close()
  }
})
