import assert from "node:assert/strict"

import test from "node:test"

import { ApiError } from "../../api/client.ts"

import type {
  DailyLearningMaterial,
  DailyLearningTurn,
} from "../../api/types.ts"

import {
  INDEXING_NOTICE,
  MAX_MATERIAL_BYTES,
  READY_AFTER_INDEXING_NOTICE,
  learningError,
  mapLearningTurn,
  materialStatus,
  reconcileIndexingNotice,
  unsupportedTurnDetail,
  validateMaterialFile,
} from "./learningApi.ts"

import { parseLearningMessage } from "./learningMessage.ts"

const material: DailyLearningMaterial = {
  material_id: "11111111-1111-4111-8111-111111111111",

  owner_id: "22222222-2222-4222-8222-222222222222",

  course_label: "Giải tích",

  filename: "dao-ham.pdf",

  mime_type: "application/pdf",

  sha256: "a".repeat(64),

  byte_size: 1024,

  page_count: 12,

  status: "READY",

  error_code: null,

  created_at: "2026-11-22T10:00:00Z",
}

const turn: DailyLearningTurn = {
  turn_id: "33333333-3333-4333-8333-333333333333",

  session_id: "44444444-4444-4444-8444-444444444444",

  owner_id: material.owner_id,

  ordinal: 2,

  role: "ASSISTANT",

  kind: "ASK",

  hint_level: null,

  content: "Đạo hàm đo tốc độ thay đổi.",

  citations: [
    {
      chunk_id: "55555555-5555-4555-8555-555555555555",

      material_id: material.material_id,

      page: 7,

      material_deleted: false,
    },
  ],

  supported: true,

  model: "fixture-model",

  prompt_version: "f3-v1",
}

test("contract-shaped citation fixture maps to the exact Vietnamese chip label", () => {
  const mapped = mapLearningTurn(
    turn,

    new Map([[material.material_id, material]]),
  )

  assert.equal(mapped.citations[0].label, "dao-ham.pdf · tr. 7")
})

test("deleted material fixture never guesses a document name", () => {
  const mapped = mapLearningTurn(
    {
      ...turn,

      citations: [{ ...turn.citations[0], material_deleted: true }],
    },

    new Map(),
  )

  assert.equal(mapped.citations[0].label, "Tài liệu đã xoá")
})

test("unsupported fixture remains citation-free", () => {
  const mapped = mapLearningTurn(
    { ...turn, supported: false, citations: [], content: "Không đủ căn cứ." },

    new Map([[material.material_id, material]]),
  )

  assert.equal(mapped.supported, false)

  assert.deepEqual(mapped.citations, [])
})

test("material status and upload validation match the Daily Learning contract", () => {
  assert.equal(materialStatus("READY").polling, false)

  assert.equal(materialStatus("INDEXING").polling, true)

  assert.match(
    validateMaterialFile({
      name: "a.pdf",

      size: MAX_MATERIAL_BYTES + 1,

      type: "application/pdf",
    })!,
    /50 MiB/,
  )

  assert.match(
    validateMaterialFile({
      name: "a.docx",

      size: 12,

      type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    })!,

    /PDF, TXT hoặc Markdown/,
  )
})

test("learningError maps English quota text and keeps Vietnamese server text", () => {
  const body = (code: string, message: string) =>
    ({ code, message, field: null, details: {}, retryable: false }) as never

  assert.match(
    learningError(
      new ApiError(409, body("TIME_CONFLICT", "F3 material quota reached.")),
    ),

    /giới hạn 20 tài liệu/,
  )

  assert.equal(
    learningError(
      new ApiError(
        409,
        body("TIME_CONFLICT", "Tài liệu đang được Assessment sử dụng."),
      ),
    ),

    "Tài liệu đang được Assessment sử dụng.",
  )
})

test("unsupportedTurnDetail suppresses duplicate boilerplate and preserves custom text", () => {
  assert.equal(
    unsupportedTurnDetail(
      "Tài liệu hiện có không đủ căn cứ để trả lời câu này",
    ),

    null,
  )

  assert.equal(
    unsupportedTurnDetail("Tài liệu hiện có chưa đủ căn cứ để trả lời."),

    null,
  )

  assert.equal(
    unsupportedTurnDetail(
      "  Đoạn trích chỉ nêu định nghĩa, thiếu dữ kiện đầu vào. ",
    ),

    "Đoạn trích chỉ nêu định nghĩa, thiếu dữ kiện đầu vào.",
  )
})

test("reconcileIndexingNotice updates or clears stale indexing notice when polling finishes", () => {
  const readyMat = { ...material, status: "READY" as const }

  const indexingMat = { ...material, status: "INDEXING" as const }

  const failedMat = { ...material, status: "FAILED" as const }

  assert.equal(
    reconcileIndexingNotice(INDEXING_NOTICE, [indexingMat], false),

    INDEXING_NOTICE,
  )

  assert.equal(
    reconcileIndexingNotice(INDEXING_NOTICE, [readyMat], true),

    READY_AFTER_INDEXING_NOTICE,
  )

  assert.equal(
    reconcileIndexingNotice(INDEXING_NOTICE, [failedMat], false),

    "",
  )

  assert.equal(
    reconcileIndexingNotice(INDEXING_NOTICE, [readyMat], false),

    "",
  )

  assert.equal(
    reconcileIndexingNotice("Thông báo khác", [readyMat], true),

    "Thông báo khác",
  )
})

test("parseLearningMessage separates grounded facts, AI reasoning, and C++ code blocks", () => {
  const raw = [
    "**Căn cứ từ tài liệu:**",

    "Đề bài yêu cầu tính tổng N số nguyên.",

    "",

    "**Phân tích & lời giải minh họa (do AI suy luận):**",

    "Dùng vòng lặp O(N).",

    "```cpp",

    "#include <iostream>",

    "int main() { return 0; }",

    "```",
  ].join("\n")

  const blocks = parseLearningMessage(raw)

  assert.deepEqual(blocks, [
    { kind: "section", tone: "grounded", title: "Căn cứ từ tài liệu" },

    { kind: "text", text: "Đề bài yêu cầu tính tổng N số nguyên." },

    {
      kind: "section",

      tone: "ai",

      title: "Phân tích & lời giải minh họa (do AI suy luận)",
    },

    { kind: "text", text: "Dùng vòng lặp O(N)." },

    {
      kind: "code",

      language: "cpp",

      code: "#include <iostream>\nint main() { return 0; }",
    },
  ])
})
