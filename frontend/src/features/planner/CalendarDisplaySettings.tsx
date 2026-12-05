import { useState } from "react"

import { Settings2 } from "lucide-react"

import Modal from "../../components/ui/Modal"

import type { CalendarDisplayRanges } from "./calendarDisplay"

import { displayRangeError } from "./calendarDisplay"

const extractHour = (hhMm: string) => hhMm.split(":")[0] ?? ""

const formatHourValue = (rawHour: string) =>
  rawHour.trim() ? `${rawHour.trim().padStart(2, "0")}:00` : ""

export default function CalendarDisplaySettings({
  ranges,

  onChange,
}: {
  ranges: CalendarDisplayRanges

  onChange: (ranges: CalendarDisplayRanges) => void
}) {
  const [open, setOpen] = useState(false)

  const [startHour, setStartHour] = useState(() => extractHour(ranges[0].start))

  const [endHour, setEndHour] = useState(() => extractHour(ranges[0].end))

  const [error, setError] = useState("")

  const save = () => {
    const start = formatHourValue(startHour)
    const end = formatHourValue(endHour)
    const nextError = displayRangeError({ start, end })

    setError(nextError)

    if (nextError) return

    onChange(
      Array.from({ length: 7 }, () => ({
        start,
        end,
      })) as unknown as CalendarDisplayRanges,
    )

    setOpen(false)
  }

  return (
    <div className="calendar-display-settings">
      <button
        className="calendar-settings-toggle"
        type="button"
        aria-label="Tùy chỉnh giờ hiển thị"
        title="Tùy chỉnh giờ hiển thị"
        aria-expanded={open}
        onClick={() => {
          setStartHour(extractHour(ranges[0].start))

          setEndHour(extractHour(ranges[0].end))

          setError("")

          setOpen(!open)
        }}
      >
        <Settings2 size={16} aria-hidden="true" />
      </button>
      {open && (
        <Modal title="Tùy chỉnh giờ hiển thị" close={() => setOpen(false)}>
        <form
          id="calendar-display-panel"
          className="calendar-display-modal-body"
          onSubmit={(event) => {
            event.preventDefault()
            save()
          }}
        >
          <div className="calendar-display-days">
              <div className="calendar-display-day">
                <strong>Cả tuần</strong>
                <label htmlFor="display-week-start">
                  Từ
                  <span
                    className={`calendar-hour-input${
                      error ? " is-invalid" : ""
                    }`}
                  >
                  <input
                      id="display-week-start"
                      name="display-week-start"
                    type="text"
                    inputMode="numeric"
                      maxLength={2}
                      value={startHour}
                      aria-label="Giờ bắt đầu hiển thị"
                      aria-invalid={!!error}
                      onChange={(event) => {
                        setStartHour(
                          event.target.value.replace(/\D/g, "").slice(0, 2),
                        )
                        setError("")
                      }}
                      onBlur={() => {
                        if (startHour) setStartHour(startHour.padStart(2, "0"))
                      }}
                  />
                    <span className="calendar-hour-suffix" aria-hidden="true">
                      :00
                    </span>
                  </span>
                </label>
                <label htmlFor="display-week-end">
                  Đến
                  <span
                    className={`calendar-hour-input${
                      error ? " is-invalid" : ""
                    }`}
                  >
                  <input
                      id="display-week-end"
                      name="display-week-end"
                    type="text"
                    inputMode="numeric"
                      maxLength={2}
                      value={endHour}
                      aria-label="Giờ kết thúc hiển thị"
                      aria-invalid={!!error}
                      onChange={(event) => {
                        setEndHour(
                          event.target.value.replace(/\D/g, "").slice(0, 2),
                        )
                        setError("")
                      }}
                      onBlur={() => {
                        if (endHour) setEndHour(endHour.padStart(2, "0"))
                      }}
                  />
                    <span className="calendar-hour-suffix" aria-hidden="true">
                      :00
                    </span>
                  </span>
                </label>
                {error && <small role="alert">{error}</small>}
              </div>
          </div>
            <p className="calendar-display-note">
              Chỉ thay đổi khung giờ nhìn thấy trên lịch cả tuần. Công việc và
              lịch học được giữ nguyên.
            </p>
          <div className="calendar-display-actions">
            <button type="button" onClick={() => setOpen(false)}>
              Đóng
            </button>
            <button type="submit" className="primary">
              Lưu hiển thị
            </button>
          </div>
        </form>
        </Modal>
      )}
    </div>
  )
}
