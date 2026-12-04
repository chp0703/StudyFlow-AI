export function isoToDisplayDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim())
  if (!match) return ""
  const [, year, month, day] = match
  return `${day}/${month}/${year}`
}

export function displayToIsoDate(display: string): string | null {
  const trimmed = display.trim()
  if (!trimmed) return null

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed)
  if (isoMatch) {
    const year = Number(isoMatch[1])
    const month = Number(isoMatch[2])
    const day = Number(isoMatch[3])
    return isValidCalendarDate(year, month, day)
      ? `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`
      : null
  }

  const dmyMatch = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed)
  if (!dmyMatch) return null

  const day = Number(dmyMatch[1])
  const month = Number(dmyMatch[2])
  const year = Number(dmyMatch[3])
  if (!isValidCalendarDate(year, month, day)) return null

  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
}

function isValidCalendarDate(
  year: number,
  month: number,
  day: number,
): boolean {
  if (year < 1900 || year > 2100) return false
  if (month < 1 || month > 12) return false
  if (day < 1 || day > 31) return false
  const probe = new Date(Date.UTC(year, month - 1, day))
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  )
}

export function formatDateTyping(raw: string, prevDisplay: string): string {
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim())
  if (iso && displayToIsoDate(raw)) {
    return `${iso[3]}/${iso[2]}/${iso[1]}`
  }

  const cleaned = raw.replace(/[^\d/]/g, "")
  // If user is deleting characters, don't force-insert slashes.
  if (cleaned.length < prevDisplay.length) {
    return cleaned.slice(0, 10)
  }

  // If user already typed slashes, preserve natural slash entry up to dd/mm/yyyy.
  if (cleaned.includes("/")) {
    return cleaned.slice(0, 10)
  }

  const digits = cleaned.slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}
