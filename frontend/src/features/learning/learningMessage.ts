import {
  createDelimitedMathRegex,
  parseDelimitedMathMatch,
  tokenizeMath,
} from "../../components/ui/math.ts"

export interface LearningSectionBlock {
  kind: "section"
  tone: "grounded" | "ai"
  title: string
}

export interface LearningCodeBlock {
  kind: "code"
  language: string
  code: string
}

export interface LearningTextBlock {
  kind: "text"
  text: string
}

export type LearningMessageBlock = LearningSectionBlock | LearningCodeBlock | LearningTextBlock

export type LearningInlineNode =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "math"; value: string; display: boolean }
  | { kind: "strong"; children: LearningInlineNode[] }

type InlineToken =
  | { kind: "text"; value: string }
  | { kind: "code"; value: string }
  | { kind: "math"; value: string; display: boolean }
  | { kind: "delim" }

function findInlineCode(
  text: string,
  from: number,
): { start: number; end: number; value: string } | null {
  for (let i = from; i < text.length; i += 1) {
    if (text[i] === "\\" && text[i + 1] === "`") {
      i += 1
      continue
    }
    if (text[i] !== "`") continue

    let end = i
    while (text[end] === "`") end += 1
    const run = end - i

    for (let j = end; j < text.length; j += 1) {
      if (text[j] === "\n" && text[j + 1] === "\n") break
      if (text[j] !== "`") continue
      let closeEnd = j
      while (text[closeEnd] === "`") closeEnd += 1
      if (closeEnd - j === run && j > end) {
        return { start: i, end: closeEnd, value: text.slice(end, j) }
      }
      j = closeEnd - 1
    }
    i = end - 1
  }
  return null
}

function tokenizeStrongDelims(text: string): InlineToken[] {
  const tokens: InlineToken[] = []
  let buffer = ""

  const flushText = () => {
    if (buffer) {
      tokens.push({ kind: "text", value: buffer })
      buffer = ""
    }
  }

  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "\\" && (text[i + 1] === "*" || text[i + 1] === "`")) {
      buffer += text[i + 1]
      i += 1
      continue
    }
    if (text[i] === "*" && text[i + 1] === "*") {
      flushText()
      tokens.push({ kind: "delim" })
      i += 1
      continue
    }
    buffer += text[i]
  }

  flushText()
  return tokens
}

function pushPlainSegment(tokens: InlineToken[], plain: string): void {
  for (const segment of tokenizeMath(plain)) {
    if (segment.kind === "math") {
      tokens.push(segment)
    } else {
      tokens.push(...tokenizeStrongDelims(segment.value))
    }
  }
}

function mergeAdjacentText(nodes: LearningInlineNode[]): LearningInlineNode[] {
  const merged: LearningInlineNode[] = []
  for (const node of nodes) {
    const prev = merged[merged.length - 1]
    if (node.kind === "text" && prev?.kind === "text") {
      prev.value += node.value
    } else {
      merged.push(node)
    }
  }
  return merged
}

function findClosingDelim(tokens: InlineToken[], openIndex: number): number {
  let hasContent = false
  for (let j = openIndex + 1; j < tokens.length; j += 1) {
    const token = tokens[j]
    if (token.kind === "text" && token.value.includes("\n\n")) return -1
    if (token.kind === "delim") return hasContent ? j : -1
    if (token.kind !== "text" || token.value.trim().length > 0) {
      hasContent = true
    }
  }
  return -1
}

export function parseLearningInline(text: string): LearningInlineNode[] {
  if (!text) return []

  const tokens: InlineToken[] = []
  const mathRe = createDelimitedMathRegex()
  let cursor = 0

  while (cursor < text.length) {
    const code = findInlineCode(text, cursor)
    mathRe.lastIndex = cursor
    const math = mathRe.exec(text)
    const codeStart = code?.start ?? Infinity
    const mathStart = math?.index ?? Infinity

    if (codeStart === Infinity && mathStart === Infinity) {
      pushPlainSegment(tokens, text.slice(cursor))
      break
    }

    if (math && mathStart < codeStart) {
      if (mathStart > cursor) pushPlainSegment(tokens, text.slice(cursor, mathStart))
      const formula = parseDelimitedMathMatch(math)
      if (formula) tokens.push(formula)
      cursor = mathRe.lastIndex
    } else if (code) {
      if (codeStart > cursor) pushPlainSegment(tokens, text.slice(cursor, codeStart))
      tokens.push({ kind: "code", value: code.value })
      cursor = code.end
    }
  }

  const nodes: LearningInlineNode[] = []
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i]
    if (token.kind !== "delim") {
      nodes.push(token)
      continue
    }

    const closeIndex = findClosingDelim(tokens, i)
    if (closeIndex !== -1) {
      const inner = tokens
        .slice(i + 1, closeIndex)
        .filter((item): item is Exclude<InlineToken, { kind: "delim" }> => item.kind !== "delim")
      nodes.push({ kind: "strong", children: mergeAdjacentText(inner) })
      i = closeIndex
    } else {
      nodes.push({ kind: "text", value: "**" })
    }
  }

  return mergeAdjacentText(nodes)
}

const SECTION_PATTERNS: readonly {
  regex: RegExp
  tone: "grounded" | "ai"
  title: string
}[] = [
  {
    regex: /^\*{0,2}căn cứ từ tài liệu\*{0,2}\s*:\s*\*{0,2}\s*/iu,
    tone: "grounded",
    title: "Căn cứ từ tài liệu",
  },
  {
    regex:
      /^\*{0,2}(?:phân tích\s*&\s*)?lời giải minh họa\s*\(do ai suy luận\)\*{0,2}\s*:\s*\*{0,2}\s*/iu,
    tone: "ai",
    title: "Phân tích & lời giải minh họa (do AI suy luận)",
  },
]

function pushTextSegment(blocks: LearningMessageBlock[], raw: string): void {
  const lines = raw.replace(/\r\n/g, "\n").split("\n")
  let textBuffer: string[] = []

  const flushText = () => {
    const joined = textBuffer.join("\n").trim()
    if (joined) blocks.push({ kind: "text", text: joined })
    textBuffer = []
  }

  for (const line of lines) {
    const trimmed = line.trim()
    const matchedSection = SECTION_PATTERNS.find((item) =>
      item.regex.test(trimmed),
    )
    if (matchedSection) {
      flushText()
      blocks.push({
        kind: "section",
        tone: matchedSection.tone,
        title: matchedSection.title,
      })
      const rest = trimmed.replace(matchedSection.regex, "").trim()
      if (rest) textBuffer.push(rest)
    } else {
      textBuffer.push(line)
    }
  }
  flushText()
}

export function parseLearningMessage(content: string): LearningMessageBlock[] {
  const normalized = content.replace(/\r\n/g, "\n").trim()
  if (!normalized) return []

  const blocks: LearningMessageBlock[] = []
  const fenceRegex = /```([a-zA-Z0-9_+-]*)[ \t]*\n([\s\S]*?)```/g
  let lastIndex = 0
  let match: RegExpExecArray | null

  while ((match = fenceRegex.exec(normalized)) !== null) {
    if (match.index > lastIndex)
      pushTextSegment(blocks, normalized.slice(lastIndex, match.index))

    blocks.push({
      kind: "code",
      language: (match[1] ?? "").trim(),
      code: (match[2] ?? "").replace(/\n+$/, ""),
    })
    lastIndex = fenceRegex.lastIndex
  }

  if (lastIndex < normalized.length)
    pushTextSegment(blocks, normalized.slice(lastIndex))

  return blocks
}
