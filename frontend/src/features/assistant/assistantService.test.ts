import test from "node:test"
import assert from "node:assert/strict"
import { getAssistantReply } from "./assistantService.ts"

test("demo attachments remain display-only and never claim extraction", () => {
  const file = {
    id: "1",
    name: "notes.pdf",
    size: "10 KB",
    type: "file" as const,
  }
  for (const input of ["", "tạo task từ tệp", "lập kế hoạch", "tóm tắt tệp"]) {
    const reply = getAssistantReply(input, [file])
    assert.match(reply.text, /Chưa tải lên hoặc đọc nội dung/)
    assert.doesNotMatch(reply.text, /đã nạp|trích xuất thành công/i)
  }
})

test("getAssistantReply accepts natural Vietnamese task and plan prompts", () => {
  assert.equal(
    getAssistantReply("tạo công việc ôn tập Cấu trúc dữ liệu").scenario,

    "task",
  )

  assert.equal(getAssistantReply("lên lịch ôn thi").scenario, "plan")

  assert.equal(getAssistantReply("dời buổi giải tích").scenario, "reschedule")
})
