import assert from "node:assert/strict"
import test from "node:test"
import {
  prepareTaskDescriptionEdit,
  presentTaskDescription,
  resolveTaskDescriptionEdit,
} from "./taskPresentation.ts"

const recommendation = "11111111-1111-4111-8111-111111111111"
const attempt = "22222222-2222-4222-8222-222222222222"
const attemptTwo = "44444444-4444-4444-8444-444444444444"
const chunk = "33333333-3333-4333-8333-333333333333"
const chunkTwo = "55555555-5555-4555-8555-555555555555"

test("ordinary and incomplete descriptions remain unchanged", () => {
  const ordinary = "Tự ôn lại chương 2\nrecommendation_id: ghi chú của tôi"
  assert.equal(presentTaskDescription(ordinary)?.summary, ordinary)
  assert.equal(presentTaskDescription(ordinary)?.isRevision, false)
  assert.equal(presentTaskDescription(null), null)
})

test("known F2 provenance is hidden while the original remains available", () => {
  const original = [
    "Bạn trả lời sai 5/5 câu trong bài kiểm tra gần nhất. Nên ôn tập lại chủ đề này.",
    `recommendation_id: ${recommendation}`,
    `attempt_ids: ${attempt}, ${attemptTwo}`,
    `chunk_ids: ${chunk}`,
  ].join("\n")
  const result = presentTaskDescription(original)!
  assert.equal(result.isRevision, true)
  assert.equal(
    result.summary,
    "Bạn trả lời sai 5/5 câu trong bài kiểm tra gần nhất. Nên ôn tập lại chủ đề này.",
  )
  assert.equal(result.original, original)
  assert.doesNotMatch(result.summary, /[0-9a-f]{8}-/i)
})

test("unknown trailing content and malformed IDs are never stripped", () => {
  for (const description of [
    `Nội dung\nrecommendation_id: ${recommendation}\nattempt_ids: not-a-uuid`,
    `Nội dung\nrecommendation_id: ${recommendation}\nchunk_ids: ${chunk}\nGhi chú khác`,
  ]) {
    assert.equal(presentTaskDescription(description)?.summary, description)
  }
})

test("long student-facing text is preserved for the disclosure", () => {
  const summary = "Nội dung dài ".repeat(80).trim()
  const original = `${summary}\nrecommendation_id: ${recommendation}\nchunk_ids: ${chunk}`
  assert.equal(presentTaskDescription(original)?.summary, summary)
})

test("invalid, partial, non-canonical, and non-contiguous footers are preserved raw", () => {
  const cases = [
    `Nội dung\nrecommendation_id: ${recommendation}`,
    `Nội dung\nattempt_ids: ${attempt}\nchunk_ids: ${chunk}`,
    `Nội dung\nrecommendation_id: ${recommendation}\nchunk_ids: ${chunk}\nattempt_ids: ${attempt}`,
    `Nội dung\nrecommendation_id: ${recommendation}\n\nattempt_ids: ${attempt}`,
    `Nội dung\nrecommendation_id: ${recommendation}\nattempt_ids: ${attempt}\nattempt_ids: ${attemptTwo}`,
    `Nội dung\nrecommendation_id: ${recommendation}, ${attempt}\nchunk_ids: ${chunk}`,
    `Nội dung\nrecommendation_id: ${recommendation}\nattempt_ids: ${attempt}, `,
    `Nội dung\nrecommendation_id: ${recommendation}\nchunk_ids: ${chunk}, , ${chunkTwo}`,
    `Nội dung\nrecommendation_id: ${recommendation}\nattempt_ids: ${attempt}\n`,
  ]

  for (const description of cases) {
    assert.equal(presentTaskDescription(description)?.isRevision, false)
    assert.equal(presentTaskDescription(description)?.summary, description)

    const edit = prepareTaskDescriptionEdit(description)
    assert.equal(edit.footer, null)
    assert.equal(edit.initialValue, description)
    assert.equal(resolveTaskDescriptionEdit(edit, description), description)
  }
})

test("form initialization and reconstruction preserve exact footer across unchanged, editing, and clearing", () => {
  const footer = [
    `recommendation_id: ${recommendation.toUpperCase()}`,
    `attempt_ids: ${attempt},   ${attemptTwo}`,
    `chunk_ids: ${chunk}, ${chunkTwo}`,
  ].join("\n")
  const original = `  Bạn trả lời sai 5/5 câu.  \n\n${footer}`

  const edit = prepareTaskDescriptionEdit(original)
  assert.equal(edit.initialValue, "Bạn trả lời sai 5/5 câu.")
  assert.equal(edit.footer, footer)

  // Unchanged description returns exact original raw text byte-for-byte.
  assert.equal(resolveTaskDescriptionEdit(edit, edit.initialValue), original)

  // Editing notes replaces only notes and preserves exact footer bytes.
  const edited = resolveTaskDescriptionEdit(edit, "Ôn kỹ phần đạo hàm")
  assert.equal(edited, `Ôn kỹ phần đạo hàm\n${footer}`)

  // Clearing notes retains exact footer without stray leading newline and round-trips.
  for (const clearedInput of ["", "   \n  "]) {
    const cleared = resolveTaskDescriptionEdit(edit, clearedInput)
    assert.equal(cleared, footer)
    const reopened = prepareTaskDescriptionEdit(cleared)
    assert.equal(reopened.initialValue, "")
    assert.equal(reopened.footer, footer)
    assert.equal(resolveTaskDescriptionEdit(reopened, ""), footer)
    assert.equal(
      resolveTaskDescriptionEdit(reopened, "Thêm lại ghi chú"),
      `Thêm lại ghi chú\n${footer}`,
    )
  }
})

test("earlier ordinary and duplicate-looking key notes stay editable while terminal footer stays intact", () => {
  const earlierNotes = [
    "Ghi chú tự thêm",
    `recommendation_id: 99999999-9999-4999-8999-999999999999`,
    `attempt_ids: 88888888-8888-4888-8888-888888888888`,
    `chunk_ids: 77777777-7777-4777-8777-777777777777`,
  ].join("\n")
  const footer = [
    `recommendation_id: ${recommendation}`,
    `attempt_ids: ${attempt}`,
    `chunk_ids: ${chunk}`,
  ].join("\n")
  const original = `${earlierNotes}\n${footer}`

  const presented = presentTaskDescription(original)!
  assert.equal(presented.isRevision, true)
  assert.equal(presented.summary, earlierNotes)

  const edit = prepareTaskDescriptionEdit(original)
  assert.equal(edit.initialValue, earlierNotes)
  assert.equal(edit.footer, footer)
  assert.equal(resolveTaskDescriptionEdit(edit, edit.initialValue), original)
  assert.equal(
    resolveTaskDescriptionEdit(edit, `${earlierNotes}\nDòng mới`),
    `${earlierNotes}\nDòng mới\n${footer}`,
  )
})

test("regular task initialization and submit behavior remain unchanged", () => {
  const emptyEdit = prepareTaskDescriptionEdit(null)
  assert.equal(emptyEdit.initialValue, "")
  assert.equal(emptyEdit.footer, null)
  assert.equal(resolveTaskDescriptionEdit(emptyEdit, ""), null)
  assert.equal(resolveTaskDescriptionEdit(emptyEdit, "  Ghi chú  "), "  Ghi chú  ")

  const regularEdit = prepareTaskDescriptionEdit("  Ghi chú ban đầu  ")
  assert.equal(regularEdit.initialValue, "  Ghi chú ban đầu  ")
  assert.equal(
    resolveTaskDescriptionEdit(regularEdit, "  Ghi chú ban đầu  "),
    "  Ghi chú ban đầu  ",
  )
  assert.equal(resolveTaskDescriptionEdit(regularEdit, ""), null)
})

test("formatted nonblank edited notes retain exact spacing, newlines, and CRLF footer", () => {
  const footer = [
    `recommendation_id: ${recommendation}`,
    `attempt_ids: ${attempt}`,
    `chunk_ids: ${chunk}`,
  ].join("\r\n")
  const original = `Ghi chú ban đầu\r\n${footer}`

  const edit = prepareTaskDescriptionEdit(original)
  const formattedNotes = "  - Mục 1\n\n  - Mục 2  \n"
  assert.equal(
    resolveTaskDescriptionEdit(edit, formattedNotes),
    `${formattedNotes}\r\n${footer}`,
  )
})
