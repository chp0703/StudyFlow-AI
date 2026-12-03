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
