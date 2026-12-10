const PROVENANCE_LINE = /^(recommendation_id|attempt_ids|chunk_ids):\s*(.+)$/
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

type ProvenanceKey = "recommendation_id" | "attempt_ids" | "chunk_ids"

export type TaskDescriptionPresentation = {
  summary: string
  original: string
  isRevision: boolean
}

export type TaskDescriptionEditState = {
  initialValue: string
  original: string | null | undefined
  footer: string | null
  separator: string
}

function parseProvenanceLine(raw: string): ProvenanceKey | null {
  const match = raw.trim().match(PROVENANCE_LINE)
  if (!match) return null

  const key = match[1] as ProvenanceKey
  const ids = match[2].split(",").map((value) => value.trim())
  if (ids.length === 0 || ids.some((id) => !UUID.test(id))) return null
  if (key === "recommendation_id" && ids.length !== 1) return null
  return key
}

function splitProvenanceFooter(description: string) {
  const lines = description.split("\n")
  let cursor = lines.length - 1
  let hasEvidence = false

  if (cursor >= 0 && parseProvenanceLine(lines[cursor]) === "chunk_ids") {
    hasEvidence = true
    cursor -= 1
  }

  if (cursor >= 0 && parseProvenanceLine(lines[cursor]) === "attempt_ids") {
    hasEvidence = true
    cursor -= 1
  }

  const anchorIndex =
    hasEvidence &&
    cursor >= 0 &&
    parseProvenanceLine(lines[cursor]) === "recommendation_id"
      ? cursor
      : -1

  if (anchorIndex === -1) return null

  const footer = lines.slice(anchorIndex).join("\n")
  const hasCrlf =
    anchorIndex > 0
      ? lines[anchorIndex - 1].endsWith("\r")
      : footer.includes("\r\n")

  return {
    summary:
      anchorIndex > 0 ? lines.slice(0, anchorIndex).join("\n").trim() : "",
    footer,
    separator: hasCrlf ? "\r\n" : "\n",
  }
}

/** Extracts displayable notes while hiding a valid F2 provenance footer. */
export function presentTaskDescription(
  description: string | null | undefined,
): TaskDescriptionPresentation | null {
  if (!description) return null
  const split = splitProvenanceFooter(description)
  return {
    summary: split ? split.summary : description,
    original: description,
    isRevision: Boolean(split),
  }
}

/** Prepares description form state for EditTaskModal without exposing F2 footer lines. */
export function prepareTaskDescriptionEdit(
  description: string | null | undefined,
): TaskDescriptionEditState {
  const split = description ? splitProvenanceFooter(description) : null
  return {
    initialValue: split ? split.summary : (description ?? ""),
    original: description,
    footer: split ? split.footer : null,
    separator: split ? split.separator : "\n",
  }
}

/** Reconstructs the saved task description, preserving an unchanged value or exact F2 footer. */
export function resolveTaskDescriptionEdit(
  edit: TaskDescriptionEditState,
  nextValue: string,
): string | null {
  if (!edit.footer) return nextValue || null
  if (nextValue === edit.initialValue) return edit.original ?? null
  return nextValue.trim()
    ? `${nextValue}${edit.separator}${edit.footer}`
    : edit.footer
}
