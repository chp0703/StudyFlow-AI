import { useEffect, useRef, useState } from "react"

import {
  displayToIsoDate,
  formatDateTyping,
  isoToDisplayDate,
} from "./dateFormat"

export default function DateInput({
  id,
  value,
  onChange,
  disabled = false,
  required = false,
  placeholder = "dd/mm/yyyy",
  "aria-label": ariaLabel,
}: {
  id?: string
  value: string
  onChange: (isoDate: string) => void
  disabled?: boolean
  required?: boolean
  placeholder?: string
  "aria-label"?: string
}) {
  const [text, setText] = useState(() => isoToDisplayDate(value))
  const nativeRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setText(isoToDisplayDate(value))
  }, [value])

  const openPicker = () => {
    if (disabled) return
    const el = nativeRef.current
    if (!el) return
    if (typeof el.showPicker === "function") {
      try {
        el.showPicker()
        return
      } catch {
        // Fallback below if browser blocks showPicker
      }
    }
    el.click()
  }

  return (
    <div className="date-input-field">
      <input
        id={id}
        type="text"
        inputMode="numeric"
        className="date-input-text"
        placeholder={placeholder}
        aria-label={ariaLabel}
        value={text}
        disabled={disabled}
        required={required}
        onChange={(e) => {
          const next = formatDateTyping(e.target.value, text)
          setText(next)
          if (!next.trim()) {
            onChange("")
            return
          }
          const iso = displayToIsoDate(next)
          if (iso) {
            onChange(iso)
          }
        }}
        onBlur={() => {
          if (!text.trim()) {
            if (value) onChange("")
            return
          }
          const iso = displayToIsoDate(text)
          if (iso) {
            setText(isoToDisplayDate(iso))
            if (iso !== value) onChange(iso)
          } else {
            setText(isoToDisplayDate(value))
          }
        }}
      />
      <input
        ref={nativeRef}
        type="date"
        tabIndex={-1}
        aria-hidden="true"
        className="date-input-native-proxy"
        value={value}
        disabled={disabled}
        onChange={(e) => {
          const iso = e.target.value
          setText(isoToDisplayDate(iso))
          onChange(iso)
        }}
      />
      <button
        type="button"
        className="date-input-picker-btn"
        aria-label="Chọn ngày từ lịch"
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
          <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
          <line x1="16" y1="2" x2="16" y2="6" />
          <line x1="8" y1="2" x2="8" y2="6" />
          <line x1="3" y1="10" x2="21" y2="10" />
        </svg>
      </button>
    </div>
  )
}
