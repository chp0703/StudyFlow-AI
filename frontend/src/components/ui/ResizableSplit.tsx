import { useCallback, useEffect, useState, type KeyboardEvent, type PointerEvent } from "react"

type UseResizablePaneOptions = {
  storageKey: string
  defaultWidth: number
  minWidth: number
  maxWidth: number
  /** "left" grows when dragging right; "right" grows when dragging left */
  side: "left" | "right"
}

export function useResizablePane({
  storageKey,
  defaultWidth,
  minWidth,
  maxWidth,
  side,
}: UseResizablePaneOptions) {
  const clamp = useCallback(
    (value: number) => Math.max(minWidth, Math.min(maxWidth, Math.round(value))),
    [minWidth, maxWidth],
  )

  const [width, setWidth] = useState<number>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (!raw) return defaultWidth
      const parsed = Number(raw)
      return Number.isFinite(parsed) ? clamp(parsed) : defaultWidth
    } catch {
      return defaultWidth
    }
  })

  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, String(width))
    } catch {
      // Ignore storage quota / private mode errors.
    }
  }, [storageKey, width])

  const reset = useCallback(() => setWidth(defaultWidth), [defaultWidth])

  const nudge = useCallback(
    (delta: number) => {
      setWidth((prev) => clamp(prev + (side === "left" ? delta : -delta)))
    },
    [clamp, side],
  )

  const onPointerDown = useCallback(
    (event: PointerEvent<HTMLDivElement>) => {
      if (event.button !== 0) return
      event.preventDefault()
      const handle = event.currentTarget
      handle.setPointerCapture(event.pointerId)
      const startX = event.clientX
      const startWidth = width
      setDragging(true)
      document.body.classList.add("sf-is-resizing")

      const onMove = (moveEvent: globalThis.PointerEvent) => {
        const dx = moveEvent.clientX - startX
        const next = side === "left" ? startWidth + dx : startWidth - dx
        setWidth(clamp(next))
      }

      const onUp = () => {
        setDragging(false)
        document.body.classList.remove("sf-is-resizing")
        window.removeEventListener("pointermove", onMove)
        window.removeEventListener("pointerup", onUp)
        window.removeEventListener("pointercancel", onUp)
      }

      window.addEventListener("pointermove", onMove)
      window.addEventListener("pointerup", onUp)
      window.addEventListener("pointercancel", onUp)
    },
    [clamp, side, width],
  )

  const onKeyDown = useCallback(
    (event: KeyboardEvent<HTMLDivElement>) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault()
        nudge(-24)
      } else if (event.key === "ArrowRight") {
        event.preventDefault()
        nudge(24)
      } else if (event.key === "Home" || event.key === "0") {
        event.preventDefault()
        reset()
      }
    },
    [nudge, reset],
  )

  return {
    width,
    dragging,
    reset,
    handleProps: {
      onPointerDown,
      onDoubleClick: reset,
      onKeyDown,
      dragging,
      width,
      minWidth,
      maxWidth,
    },
  }
}

type ResizeHandleProps = {
  label: string
  dragging: boolean
  width: number
  minWidth: number
  maxWidth: number
  onPointerDown: (event: PointerEvent<HTMLDivElement>) => void
  onDoubleClick: () => void
  onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => void
}

export function ResizeHandle({
  label,
  dragging,
  width,
  minWidth,
  maxWidth,
  onPointerDown,
  onDoubleClick,
  onKeyDown,
}: ResizeHandleProps) {
  return (
    <div
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      title="Kéo để mở rộng / thu hẹp khung · Nhấp đúp để đặt lại"
      className={`sf-resize-handle${dragging ? " is-dragging" : ""}`}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onKeyDown={onKeyDown}
    >
      <span className="sf-resize-grip" aria-hidden="true" />
    </div>
  )
}
