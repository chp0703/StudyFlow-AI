import assert from "node:assert/strict"
import test from "node:test"
import { readFileSync } from "node:fs"
import { summarize } from "./mappers.ts"
import type { ActionPresentation } from "./types.ts"

test("B7 summary exposes observed errors, user choices and confidence/source limits", () => {
  const rec = JSON.parse(
    readFileSync(
      new URL(
        "../../../contracts/examples/valid/RevisionRecommendation.json",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  const chunk = JSON.parse(
    readFileSync(
      new URL(
        "../../../contracts/examples/valid/MaterialChunk.json",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  const p = {
    kind: "ACTION_PRESENTATION",
    pending_action: { intent: "ACCEPT_REVISION_RECOMMENDATION" },
    candidate: null,
    proposal: null,
    normalized_command: null,
    effective_policy: null,
    revision_recommendation: rec,
    revision_source_chunks: [chunk],
  } as unknown as ActionPresentation
  const before = structuredClone(p)
  const result = summarize(p)
  assert.match(result.title, /Gợi ý ôn tập/)
  const text = result.details.map((d) => `${d.label}: ${d.value}`).join("\n")
  assert.match(text, /3\/4 câu sai \(75%\)/)
  assert.doesNotMatch(text, /câu sai hoặc bỏ qua/)
  assert.doesNotMatch(text, /LOW/)
  assert.match(text, /Thấp:/)
  assert.ok(!text.includes(rec.evidence.attempt_ids[0]))
  assert.ok(!text.includes(chunk.chunk_id))
  assert.ok(text.includes(chunk.text))
  assert.match(text, /Thời lượng do bạn chọn/)
  assert.deepEqual(p, before)
})

test("B7 summary uses graded_question_count and omission-aware wording when present", () => {
  const rec = JSON.parse(
    readFileSync(
      new URL(
        "../../../contracts/examples/valid/RevisionRecommendation.json",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  const chunk = JSON.parse(
    readFileSync(
      new URL(
        "../../../contracts/examples/valid/MaterialChunk.json",
        import.meta.url,
      ),
      "utf8",
    ),
  )
  for (const [evidence, expected] of [
    [
      {
        ...rec.evidence,
        graded_question_count: 10,
        valid_response_count: 6,
        error_count: 9,
        error_rate: 0.9,
      },
      "9/10 câu sai hoặc bỏ qua (90%)",
    ],
    [
      {
        ...rec.evidence,
        graded_question_count: 10,
        valid_response_count: 0,
        error_count: 10,
        error_rate: 1,
      },
      "10/10 câu sai hoặc bỏ qua (100%)",
    ],
  ] as const) {
    const p = {
      kind: "ACTION_PRESENTATION",
      pending_action: { intent: "ACCEPT_REVISION_RECOMMENDATION" },
      candidate: null,
      proposal: null,
      normalized_command: null,
      effective_policy: null,
      revision_recommendation: { ...rec, evidence },
      revision_source_chunks: [chunk],
    } as unknown as ActionPresentation
    const result = summarize(p)
    const observed = result.details.find((d) => d.label === "Kết quả quan sát")
    assert.deepEqual(observed, { label: "Kết quả quan sát", value: expected })
  }
})
