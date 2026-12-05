import { useEffect, useRef, useState } from "react"
import { formatTimeTyping, normalizeTimeInput } from "./timeFormat"

interface TimeInputProps {
  id?: string
  value: string
  onChange: (hhMm: string) => void
  disabled?: boolean
  required?: boolean
  className?: string
  placeholder?: string
  "aria-label"?: string
}

export function TimeInput({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  className = "",
  placeholder = "hh:mm",
  "aria-label": ariaLabel,
}: TimeInputProps) {
  const [text, setText] = useState(() => normalizeTimeInput(value) ?? value)
  const [focused, setFocused] = useState(false)
  const nativeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!focused) {
      setText(normalizeTimeInput(value) ?? value)
    }
  }, [value, focused])

  const handleTextChange = (raw: string) => {
    const formatted = formatTimeTyping(raw, text)
    setText(formatted)
    if (!formatted.trim()) {
      onChange("")
      return
    }
    const normalized = normalizeTimeInput(formatted)
    if (normalized) {
      onChange(normalized)
    }
  }

  const handleBlur = () => {
    setFocused(false)
    const trimmed = text.trim()
    if (!trimmed) {
      setText("")
      onChange("")
      return
    }
    const normalized = normalizeTimeInput(trimmed)
    if (normalized) {
      setText(normalized)
      if (normalized !== value) onChange(normalized)
    } else {
      setText(normalizeTimeInput(value) ?? value)
    }
  }

  const openPicker = () => {
    const picker = nativeRef.current
    if (!picker || disabled) return
    if (typeof picker.showPicker === "function") {
      try {
        picker.showPicker()
        return
      } catch {
        // Fallback when showPicker is blocked by browser environment
      }
    }
    picker.click()
  }

  return (
    <div className="date-input-field">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        maxLength={5}
        value={text}
        disabled={disabled}
        required={required}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={`date-input-text ${className}`.trim()}
        onFocus={() => setFocused(true)}
        onBlur={handleBlur}
        onChange={(e) => handleTextChange(e.target.value)}
      />
      <input
        ref={nativeRef}
        type="time"
        tabIndex={-1}
        aria-hidden="true"
        className="date-input-native-proxy"
        value={normalizeTimeInput(value) ?? ""}
        disabled={disabled}
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          onChange(next)
        }}
      />
      <button
        type="button"
        className="date-input-picker-btn"
        aria-label="Chọn giờ từ bảng giờ"
        title="Chọn giờ"
        disabled={disabled}
        onClick={openPicker}
      >
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
      </button>
    </div>
  )
}
