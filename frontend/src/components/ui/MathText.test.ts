import assert from "node:assert/strict"
import test from "node:test"
import { renderMathToHtml, tokenizeMath } from "./math.ts"

test("tokenizeMath parses delimited inline and display LaTeX", () => {
  const segments = tokenizeMath("Cho $a^2 + b^2 = c^2$ và \\[\\frac{1}{2}\\]")
  assert.deepEqual(segments, [
    { kind: "text", value: "Cho " },
    { kind: "math", value: "a^2 + b^2 = c^2", display: false },
    { kind: "text", value: " và " },
    { kind: "math", value: "\\frac{1}{2}", display: true },
  ])
})

test("tokenizeMath renders bare subscripts/superscripts like x_n and x_{n-1} without breaking filenames", () => {
  const segments = tokenizeMath("x_1 = 1; x_n = 2x_{n-1} + 1 với n > 1")
  assert.equal(
    segments
      .filter((s) => s.kind === "math")
      .map((s) => s.value)
      .join("|"),
    "x_1|x_n|x_{n-1}",
  )

  const fileSegments = tokenizeMath("Chuong_4_He.pdf và giá $100")
  assert.deepEqual(fileSegments, [
    { kind: "text", value: "Chuong_4_He.pdf và giá $100" },
  ])
})

test("tokenizeMath handles Greek letters, combined sub/superscripts, and compound bases like nC_2", () => {
  const poly = tokenizeMath("a_0 λ^k + a_1 λ^{k-1} + ... + a_k = 0")
  assert.equal(
    poly
      .filter((s) => s.kind === "math")
      .map((s) => s.value)
      .join("|"),
    "a_0|λ^k|a_1|λ^{k-1}|a_k",
  )

  const recurrence = tokenizeMath("x_n = (C_1 + nC_2)·λ_0^n và λ_0")
  assert.equal(
    recurrence
      .filter((s) => s.kind === "math")
      .map((s) => s.value)
      .join("|"),
    "x_n|C_1|nC_2|λ_0^n|λ_0",
  )
})

test("renderMathToHtml outputs KaTeX markup", () => {
  const html = renderMathToHtml("x_{n-1}", false)
  assert.match(html, /class="katex"/)
  assert.match(html, /n-1/)

  const greekHtml = renderMathToHtml("λ_0^n", false)
  assert.match(greekHtml, /class="katex"/)
  assert.match(greekHtml, /λ/)
})
