import assert from "node:assert/strict"
import test from "node:test"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { createServer } from "vite"
import type { ChatMessage } from "../../types/assistant.ts"

const quizProposalMessage: ChatMessage = {
  id: "msg-quiz-draft-1",
  role: "assistant",
  category: "PROPOSAL",
  text: "Đã tạo bộ câu hỏi nháp.",
  timestamp: "2026-12-02T14:00:00Z",
  proposal: {
    intent: "VERIFY_QUESTION_DRAFTS",
    title: "Bộ câu hỏi nháp chờ xác nhận",
    caveat: "",
    status: "awaiting_approval",
    details: [
      { label: "Số câu hỏi", value: "1" },
      { label: "Chủ đề", value: "Địa chỉ IPv4" },
      { label: "Câu 1", value: "IPv4 gồm mấy byte?" },
      { label: "Lựa chọn câu 1", value: "A: 2 bytes | B: 4 bytes" },
      { label: "Đáp án đề xuất câu 1", value: "B (4 bytes)" },
      {
        label: "Giải thích câu 1",
        value: "Theo slide trang 8: IPv4 dài 4 bytes.",
      },
      { label: "Nguồn câu 1", value: "Trang 8 (Địa chỉ IPv4)" },
    ],
  },
}

test("ChatTranscript hides quiz draft answers and explanations by default behind reveal button", async () => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
  })
  try {
    const { default: ChatTranscript } = await server.ssrLoadModule(
      "/src/features/assistant/ChatTranscript.tsx",
    )
    const html = renderToStaticMarkup(
      createElement(ChatTranscript, {
        apiEnabled: true,
        thinking: false,
        messages: [quizProposalMessage],
        transcriptRef: { current: null },
        shouldScroll: { current: false },
        activeClarification: null,
        clarificationForm: () => null,
        onOpenPlanner: () => {},
        decide: () => {},
      }),
    )

    assert.match(html, /Bộ câu hỏi nháp chờ xác nhận/)
    assert.match(html, /IPv4 gồm mấy byte\?/)
    assert.match(html, /Nguồn câu 1/)
    assert.match(html, /Hiện đáp án để kiểm chứng/)
    assert.doesNotMatch(html, /Đáp án đề xuất câu 1/)
    assert.doesNotMatch(html, /Giải thích câu 1/)
    assert.doesNotMatch(html, /Theo slide trang 8: IPv4 dài 4 bytes/)
  } finally {
    await server.close()
  }
})
