import katex from "katex"

type TextSegment = { kind: "text"; value: string }
type FormulaSegment = { kind: "math"; value: string; display: boolean }
export type MathSegment = TextSegment | FormulaSegment

const DELIMITED_RE =
  /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$(?!\d+(?:[.,]\d+)?(?:\s|$|[.,;!?)]))([^\n$]+?)\$/g

const BARE_MATH_RE =
  /(\\(?:frac|dfrac|tfrac|sqrt|sum|prod|int|lim|log|ln|sin|cos|tan|alpha|beta|gamma|delta|theta|lambda|mu|pi|sigma|omega|varphi|phi|infty|partial|cdot|times|div|pm|mp|le|leq|ge|geq|ne|neq|approx|equiv|to|rightarrow|leftarrow|Rightarrow|forall|exists|in|notin|subset|cup|cap)\b(?:\s*(?:\{[^{}]*\}|\[[^\[\]]*\]))*|(?<![A-Za-z_])(?:[a-z][A-Z]|[A-Za-z0-9α-ωΑ-Ω])(?:_\{[^}]+\}|_[A-Za-z0-9α-ωΑ-Ω]|\^\{[^}]+\}|\^[A-Za-z0-9α-ωΑ-Ω])+(?![A-Za-z0-9_]))/g

const UNICODE_TO_LATEX: Record<string, string> = {
  α: "\\alpha",
  β: "\\beta",
  γ: "\\gamma",
  δ: "\\delta",
  ε: "\\varepsilon",
  ζ: "\\zeta",
  η: "\\eta",
  θ: "\\theta",
  κ: "\\kappa",
  λ: "\\lambda",
  μ: "\\mu",
  ν: "\\nu",
  ξ: "\\xi",
  π: "\\pi",
  ρ: "\\rho",
  σ: "\\sigma",
  τ: "\\tau",
  φ: "\\varphi",
  χ: "\\chi",
  ψ: "\\psi",
  ω: "\\omega",
  Γ: "\\Gamma",
  Δ: "\\Delta",
  Θ: "\\Theta",
  Λ: "\\Lambda",
  Π: "\\Pi",
  Σ: "\\Sigma",
  Φ: "\\Phi",
  Ψ: "\\Psi",
  Ω: "\\Omega",
  "·": "\\cdot",
  "×": "\\times",
  "±": "\\pm",
  "≤": "\\le",
  "≥": "\\ge",
  "≠": "\\ne",
  "≈": "\\approx",
  "∞": "\\infty",
}

const UNICODE_MATH_RE = new RegExp(
  `[${Object.keys(UNICODE_TO_LATEX).join("")}]`,
  "g",
)

function normalizeUnicodeMath(tex: string): string {
  return tex.replace(UNICODE_MATH_RE, (ch, offset: number, full: string) => {
    const cmd = UNICODE_TO_LATEX[ch] ?? ch
    const next = full[offset + ch.length]
    return next && /[A-Za-z]/.test(next) ? `${cmd} ` : cmd
  })
}

function splitBareMath(text: string): MathSegment[] {
  const result: MathSegment[] = []
  let lastIndex = 0

  for (const match of text.matchAll(BARE_MATH_RE)) {
    const index = match.index ?? 0
    if (index > lastIndex) {
      result.push({ kind: "text", value: text.slice(lastIndex, index) })
    }
    result.push({ kind: "math", value: match[0], display: false })
    lastIndex = index + match[0].length
  }

  if (lastIndex < text.length) {
    result.push({ kind: "text", value: text.slice(lastIndex) })
  }

  return result
}

export const createDelimitedMathRegex = () => new RegExp(DELIMITED_RE.source, "g")

export function parseDelimitedMathMatch(
  match: RegExpExecArray | RegExpMatchArray,
): FormulaSegment | null {
  const displayTex = match[1] ?? match[2]
  const inlineTex = match[3] ?? match[4]
  if (displayTex !== undefined) {
    return { kind: "math", value: displayTex.trim(), display: true }
  }
  if (inlineTex !== undefined) {
    return { kind: "math", value: inlineTex.trim(), display: false }
  }
  return null
}

export function tokenizeMath(input: string): MathSegment[] {
  if (!input) return []

  const segments: MathSegment[] = []
  let lastIndex = 0

  for (const match of input.matchAll(DELIMITED_RE)) {
    const index = match.index ?? 0
    if (index > lastIndex) {
      segments.push(...splitBareMath(input.slice(lastIndex, index)))
    }

    const formula = parseDelimitedMathMatch(match)
    if (formula) segments.push(formula)

    lastIndex = index + match[0].length
  }

  if (lastIndex < input.length) {
    segments.push(...splitBareMath(input.slice(lastIndex)))
  }

  return segments
}

export function renderMathToHtml(tex: string, displayMode: boolean): string {
  return katex.renderToString(normalizeUnicodeMath(tex), {
    displayMode,
    throwOnError: false,
    strict: false,
    output: "htmlAndMathml",
  })
}
