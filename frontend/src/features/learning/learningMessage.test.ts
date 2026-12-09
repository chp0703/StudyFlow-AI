import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import test from "node:test"
import { parseLearningInline, parseLearningMessage } from "./learningMessage.ts"

const messageContentSource = readFileSync(
  new URL("./LearningMessageContent.tsx", import.meta.url),
  "utf8",
)

test("parseLearningInline renders balanced double asterisks as strong and keeps unpaired markers literal", () => {
  assert.deepEqual(parseLearningInline("Đây là **khái niệm chính** trong bài."), [
    { kind: "text", value: "Đây là " },
    { kind: "strong", children: [{ kind: "text", value: "khái niệm chính" }] },
    { kind: "text", value: " trong bài." },
  ])

  assert.deepEqual(parseLearningInline("**chưa đóng và **cụm này**"), [
    { kind: "strong", children: [{ kind: "text", value: "chưa đóng và " }] },
    { kind: "text", value: "cụm này**" },
  ])

  assert.deepEqual(parseLearningInline("**chưa đóng"), [
    { kind: "text", value: "**chưa đóng" },
  ])

  assert.deepEqual(parseLearningInline("****"), [
    { kind: "text", value: "****" },
  ])

  assert.deepEqual(parseLearningInline("**   **"), [
    { kind: "text", value: "**   **" },
  ])
})

test("parseLearningInline treats inline backtick code as literal and protects asterisks and math inside code", () => {
  assert.deepEqual(
    parseLearningInline("Dùng `a * b` và `**not strong**` với `$x^2$` và `<span>`."),
    [
      { kind: "text", value: "Dùng " },
      { kind: "code", value: "a * b" },
      { kind: "text", value: " và " },
      { kind: "code", value: "**not strong**" },
      { kind: "text", value: " với " },
      { kind: "code", value: "$x^2$" },
      { kind: "text", value: " và " },
      { kind: "code", value: "<span>" },
      { kind: "text", value: "." },
    ],
  )

  assert.deepEqual(parseLearningInline("Mở `chưa đóng và **đậm**"), [
    { kind: "text", value: "Mở `chưa đóng và " },
    { kind: "strong", children: [{ kind: "text", value: "đậm" }] },
  ])
})

test("parseLearningInline preserves math formulas and asterisks inside math while allowing strong around math/code", () => {
  assert.deepEqual(parseLearningInline("Xét $a**2 + b * c$ và $$E = mc^2$$."), [
    { kind: "text", value: "Xét " },
    { kind: "math", value: "a**2 + b * c", display: false },
    { kind: "text", value: " và " },
    { kind: "math", value: "E = mc^2", display: true },
    { kind: "text", value: "." },
  ])

  assert.deepEqual(parseLearningInline("**Công thức $E = mc^2$ và hàm `solve()`**"), [
    {
      kind: "strong",
      children: [
        { kind: "text", value: "Công thức " },
        { kind: "math", value: "E = mc^2", display: false },
        { kind: "text", value: " và hàm " },
        { kind: "code", value: "solve()" },
      ],
    },
  ])

  assert.deepEqual(parseLearningInline("**chưa đóng $a**b$"), [
    { kind: "text", value: "**chưa đóng " },
    { kind: "math", value: "a**b", display: false },
  ])

  assert.deepEqual(
    parseLearningInline("Biểu thức \\(\\text{``x''}\\) và ``a ` * b``."),
    [
      { kind: "text", value: "Biểu thức " },
      { kind: "math", value: "\\text{``x''}", display: false },
      { kind: "text", value: " và " },
      { kind: "code", value: "a ` * b" },
      { kind: "text", value: "." },
    ],
  )
})

test("parseLearningInline handles escaped delimiters, raw HTML text, and citation markers safely", () => {
  assert.deepEqual(parseLearningInline("\\**không đậm\\** và \\`không code\\`"), [
    { kind: "text", value: "**không đậm** và `không code`" },
  ])

  assert.deepEqual(
    parseLearningInline("<script>alert(1)</script> **An toàn** [1] (Trang 3)"),
    [
      { kind: "text", value: "<script>alert(1)</script> " },
      { kind: "strong", children: [{ kind: "text", value: "An toàn" }] },
      { kind: "text", value: " [1] (Trang 3)" },
    ],
  )
})

test("parseLearningMessage preserves existing sections and fenced code alongside inline strong", () => {
  const blocks = parseLearningMessage(
    [
      "**Căn cứ từ tài liệu:**",
      "Ý **quan trọng** ở [1].",
      "```ts",
      "const x = **notStrong**",
      "```",
    ].join("\n"),
  )

  assert.deepEqual(blocks, [
    { kind: "section", tone: "grounded", title: "Căn cứ từ tài liệu" },
    { kind: "text", text: "Ý **quan trọng** ở [1]." },
    { kind: "code", language: "ts", code: "const x = **notStrong**" },
  ])
})

test("LearningMessageContent renders semantic strong/code without new raw HTML insertion and preserves copy", () => {
  assert.match(messageContentSource, /<strong\b/)
  assert.match(messageContentSource, /<code\b/)
  assert.match(messageContentSource, /learning-code-copy/)
  assert.match(messageContentSource, /renderMathToHtml/)
  const rawHtmlOccurrences = messageContentSource.match(/dangerouslySetInnerHTML/g) ?? []
  assert.equal(rawHtmlOccurrences.length, 1)
})
