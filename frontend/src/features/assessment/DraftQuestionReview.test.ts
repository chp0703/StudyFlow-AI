import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import type { MaterialChunk, QuestionDraft } from "../../api/types.ts"

const sampleDraft: QuestionDraft = {
  assessment_version: "1.0.0",
  question_id: "q-draft-1",
  user_id: "user-1",
  conversation_id: "conv-1",
  material_id: "mat-1",
  version: 1,
  topic: "Địa chỉ IPv4",
  question_type: "MCQ",
  stem: "Địa chỉ IPv4 có kích thước bao nhiêu bit?",
  options: [
    { option_id: "A", text: "16 bits" },
    { option_id: "B", text: "32 bits" },
    { option_id: "C", text: "64 bits" },
    { option_id: "D", text: "128 bits" },
  ],
  answer_key: "B",
  explanation: "Slide trang 8 nêu IPv4 gồm 4 bytes (32 bits).",
  source_chunk_ids: ["chunk-8"],
  status: "DRAFT",
  model: "deepseek-chat",
  prompt_version: "1.0.0",
  verified_at: null,
  created_at: "2026-12-02T00:00:00Z",
  updated_at: "2026-12-02T00:00:00Z",
}

const sampleChunks: MaterialChunk[] = [
  {
    chunk_id: "chunk-8",
    material_id: "mat-1",
    user_id: "user-1",
    page: 8,
    topic: "Địa chỉ IPv4",
    chunk_index: 0,
    text: "Địa chỉ IPv4 có kích thước 4 bytes (32 bits).",
    created_at: "2026-12-02T00:00:00Z",
  },
]

test("DraftQuestionReview hides answer highlight and explanation by default while keeping source citations", async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  })
  try {
    const { default: DraftQuestionReview } = await server.ssrLoadModule(
      "/src/features/assessment/DraftQuestionReview.tsx",
    )
    const hiddenHtml = renderToStaticMarkup(
      createElement(DraftQuestionReview, {
        draft: sampleDraft,
        drafts: [sampleDraft],
        reviewIndex: 0,
        filename: "Dia_chi_IPv4.pdf",
        chunks: sampleChunks,
        answerRevealed: false,
        onToggleReveal: () => {},
        onSelectIndex: () => {},
        decisionActions: createElement("div", null, "DECISION_SLOT"),
      }),
    )

    assert.doesNotMatch(hiddenHtml, /class="is-answer"/)
    assert.doesNotMatch(hiddenHtml, /Slide trang 8 nêu IPv4 gồm 4 bytes/)
    assert.doesNotMatch(hiddenHtml, /Đáp án đề xuất: B/)
    assert.match(hiddenHtml, /Hiện đáp án để kiểm chứng/)
    assert.match(hiddenHtml, /aria-expanded="false"/)
    assert.match(hiddenHtml, /Nguồn đối chiếu/)
    assert.match(hiddenHtml, /Dia_chi_IPv4\.pdf · trang 8, đoạn 1/)

    const revealedHtml = renderToStaticMarkup(
      createElement(DraftQuestionReview, {
        draft: sampleDraft,
        drafts: [sampleDraft],
        reviewIndex: 0,
        filename: "Dia_chi_IPv4.pdf",
        chunks: sampleChunks,
        answerRevealed: true,
        onToggleReveal: () => {},
        onSelectIndex: () => {},
        decisionActions: createElement("div", null, "DECISION_SLOT"),
      }),
    )

    assert.match(revealedHtml, /class="is-answer"/)
    assert.match(revealedHtml, /Đáp án đề xuất: B/)
    assert.match(revealedHtml, /Slide trang 8 nêu IPv4 gồm 4 bytes/)
    assert.match(revealedHtml, /Ẩn đáp án/)
    assert.match(revealedHtml, /aria-expanded="true"/)
  } finally {
    await server.close()
  }
})
