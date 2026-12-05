import { TASK_COLOR_OPTIONS } from "./clarification"

export default function TaskColorPicker({
  color,
  onChange,
  disabled,
}: {
  color: string
  onChange: (color: string) => void
  disabled: boolean
}) {
  const normalized = color.trim().toUpperCase()

  return (
    <div className="task-color-picker">
      <span className="planner-clarification-label-row">
        <span
          id="planner-task-color-label"
          className="planner-clarification-label"
        >
          Nhãn màu
        </span>
      </span>
      <div
        className="task-color-swatches"
        role="radiogroup"
        aria-labelledby="planner-task-color-label"
      >
        <button
          type="button"
          role="radio"
          aria-checked={!normalized}
          aria-label="Mặc định"
          title="Mặc định"
          className={`task-color-option is-default${
            !normalized ? " is-selected" : ""
          }`}
          disabled={disabled}
          onClick={() => onChange("")}
        >
          {!normalized && (
            <svg
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.8"
              strokeLinecap="round"
              strokeLinejoin="round"
          aria-hidden="true"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          )}
        </button>
        {TASK_COLOR_OPTIONS.map((option) => {
          const isSelected = normalized === option.value
          return (
            <button
              key={option.value}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={option.label}
              title={option.label}
              className={`task-color-option${isSelected ? " is-selected" : ""}`}
              style={{ backgroundColor: option.value }}
          disabled={disabled}
              onClick={() => onChange(option.value)}
        >
              {isSelected && (
                <svg
                  width="13"
                  height="13"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
