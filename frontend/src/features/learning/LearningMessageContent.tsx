import { Fragment, useEffect, useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"
import { renderMathToHtml } from "../../components/ui/math.ts"
import {
  parseLearningInline,
  parseLearningMessage,
  type LearningInlineNode,
} from "./learningMessage.ts"

export interface LearningMessageContentProps {
  content: string
}

export default function LearningMessageContent({
  content,
}: LearningMessageContentProps) {
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null)
  const blocks = parseLearningMessage(content)

  useEffect(() => {
    if (copiedIndex === null) return
    const timer = window.setTimeout(() => setCopiedIndex(null), 1800)
    return () => window.clearTimeout(timer)
  }, [copiedIndex])

  const copyCode = async (index: number, code: string) => {
    try {
      await navigator.clipboard?.writeText(code)
      setCopiedIndex(index)
    } catch {}
  }

  const renderInlineNodes = (nodes: LearningInlineNode[]): ReactNode[] =>
    nodes.map((node, index) => {
      if (node.kind === "text") {
        return <Fragment key={index}>{node.value}</Fragment>
      }
      if (node.kind === "code") {
        return (
          <code key={index} className="learning-inline-code">
            {node.value}
          </code>
        )
      }
      if (node.kind === "math") {
        return (
          <span
            key={index}
            className={node.display ? "block my-2 overflow-x-auto" : undefined}
            dangerouslySetInnerHTML={{
              __html: renderMathToHtml(node.value, node.display),
            }}
          />
        )
      }
      return <strong key={index}>{renderInlineNodes(node.children)}</strong>
    })

  if (!blocks.length)
    return <p>{renderInlineNodes(parseLearningInline(content))}</p>

  return (
    <div className="learning-message-content">
      {blocks.map((block, index) => {
        if (block.kind === "section") {
          return (
            <div
              key={`${block.kind}-${index}`}
              className={`learning-section-badge is-${block.tone}`}
            >
              {block.title}
            </div>
          )
        }
        if (block.kind === "code") {
          const copied = copiedIndex === index
          return (
            <div key={`${block.kind}-${index}`} className="learning-code-block">
              <div className="learning-code-header">
                <span>{block.language || "code"}</span>
                <button
                  type="button"
                  className="learning-code-copy"
                  aria-label="Sao chép đoạn code"
                  onClick={() => void copyCode(index, block.code)}
                >
                  {copied ? (
                    <Check size={13} aria-hidden="true" />
                  ) : (
                    <Copy size={13} aria-hidden="true" />
                  )}
                  <span>{copied ? "Đã sao chép" : "Sao chép"}</span>
                </button>
              </div>
              <pre>
                <code>{block.code}</code>
              </pre>
            </div>
          )
        }
        return (
          <p key={`${block.kind}-${index}`}>
            {renderInlineNodes(parseLearningInline(block.text))}
          </p>
        )
      })}
    </div>
  )
}
