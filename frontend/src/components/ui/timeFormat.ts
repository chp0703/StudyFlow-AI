export function normalizeTimeInput(raw: string): string | null {
  const trimmed = raw.trim()
  const match = trimmed.match(/^(\d{1,2})\s*[:hH.]\s*(\d{2})$/)
  if (!match) return null

  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (
    !Number.isInteger(hours) ||
    !Number.isInteger(minutes) ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59
  ) {
    return null
  }

  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`
}

export function formatTimeTyping(raw: string, previousDisplay: string): string {
  // "9:" / "9h" -> "09:" so a single-digit hour followed by a separator is kept.
  if (raw.length > previousDisplay.length)
    raw = raw.replace(/^(\d)(?=\s*[:hH.])/, "0$1")
  const digits = raw.replace(/\D/g, "").slice(0, 4)
  if (digits.length === 0) return ""

  const prevDigits = previousDisplay.replace(/\D/g, "")
  if (
    raw.length < previousDisplay.length ||
    digits.length < prevDigits.length
  ) {
    if (digits.length <= 2) return digits
    return `${digits.slice(0, 2)}:${digits.slice(2)}`
  }

  if (digits.length < 2) return digits
  if (digits.length === 2) return `${digits}:`
  return `${digits.slice(0, 2)}:${digits.slice(2)}`
}
