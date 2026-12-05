import { Fragment, useMemo } from "react"
import { renderMathToHtml, tokenizeMath } from "./math"

export default function MathText({ text }: { text: string }) {
  const segments = useMemo(() => tokenizeMath(text), [text])

  if (!segments.length) return null

  return (
    <>
      {segments.map((segment, index) =>
        segment.kind === "text" ? (
          <Fragment key={index}>{segment.value}</Fragment>
        ) : (
          <span
            key={index}
            className={
              segment.display ? "block my-2 overflow-x-auto" : undefined
            }
            dangerouslySetInnerHTML={{
              __html: renderMathToHtml(segment.value, segment.display),
            }}
          />
        ),
      )}
    </>
  )
}
