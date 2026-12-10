import { useEffect, useId, useRef, useState } from "react"
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CalendarDays,
  Check,
  Compass,
  Sparkles,
  X,
} from "lucide-react"
import Button from "../components/ui/Button"
import Modal from "../components/ui/Modal"

type Destination = "Assistant" | "Planner" | "assessment" | "learning" | "Team" | "Guide"
type Placement = "right" | "bottom" | "left" | "top" | "center"

type PopoverPosition = {
  left: number
  top: number
  placement: Placement
  arrowOffset: number
}

type TourStep = {
  destination: Destination
  target: string
  title: string
  description: string
}

function tourSteps(connected: boolean): TourStep[] {
  return [
    {
      destination: "Assistant",
      target: "#assistant-input",
      title: "Trang chủ & Trợ lý AI",
      description:
        "Nhập yêu cầu học tập bằng tiếng Việt tự nhiên ngay tại đây — trợ lý sẽ bóc tách và lập bản nháp chờ bạn xác nhận.",
    },
    {
      destination: "Planner",
      target: "#planner-command-input",
      title: "Lập kế hoạch tự động",
      description:
        "Thêm việc học, khai báo giờ bận hoặc yêu cầu tự xếp lịch trực tiếp từ thanh lệnh này.",
    },
    {
      destination: "assessment",
      target: connected
        ? "#study-assessment-panel .assessment-steps"
        : "#study-assessment-panel [role=radiogroup]",
      title: "Đánh giá kiến thức",
      description: connected
        ? "Tải tài liệu, duyệt bộ câu hỏi rồi làm bài tại khu vực này để hệ thống chấm điểm và gợi ý ôn tập."
        : "Chọn đáp án trực tiếp tại khu vực đang khoanh sáng để thử luồng làm bài và chấm điểm minh họa.",
    },
    {
      destination: "learning",
      target:
        "#study-learning-panel [data-learning-materials-tab], #study-learning-panel .learning-materials-card",
      title: "Học cùng AI theo tài liệu",
      description:
        "Chọn tài liệu ở khu vực này để mở phiên tự học có trích dẫn trang và gợi ý 3 mức độ.",
    },
    {
      destination: "Team",
      target: "[data-team-heading]",
      title: "Đội ngũ thực hiện",
      description:
        "Khám phá 6 thành viên xây dựng StudyFlow AI, lọc theo vai trò và xem đóng góp của từng người.",
    },
    {
      destination: "Guide",
      target: '.sidebar-bottom button[aria-label="Cài đặt"]',
      title: "Hướng dẫn & Cài đặt",
      description:
        "Mở Cài đặt tại nút đang đánh dấu để tùy chỉnh ứng dụng, hoặc quay lại Hướng dẫn bất cứ lúc nào.",
    },
  ]
}

function clamp(value: number, min: number, max: number): number {
  if (max < min) return min
  return Math.min(Math.max(value, min), max)
}

function computePopoverPosition(
  bounds: DOMRect,
  coachWidth: number,
  coachHeight: number,
  padding: number,
): PopoverPosition {
  const vw = window.innerWidth
  const vh = window.innerHeight
  const margin = 16
  const gap = 16

  const spotLeft = bounds.left - padding
  const spotRight = bounds.right + padding
  const spotTop = bounds.top - padding
  const spotBottom = bounds.bottom + padding
  const spotCenterX = (spotLeft + spotRight) / 2
  const spotCenterY = (spotTop + spotBottom) / 2

  const fitsRight = spotRight + gap + coachWidth <= vw - margin
  const fitsBottom = spotBottom + gap + coachHeight <= vh - margin
  const fitsLeft = spotLeft - gap - coachWidth >= margin
  const fitsTop = spotTop - gap - coachHeight >= margin

  let placement: Placement = "center"
  let left = (vw - coachWidth) / 2
  let top = vh - coachHeight - margin

  if (fitsRight) {
    placement = "right"
    left = spotRight + gap
    top = clamp(spotCenterY - coachHeight / 2, margin, vh - coachHeight - margin)
  } else if (fitsBottom) {
    placement = "bottom"
    left = clamp(spotCenterX - coachWidth / 2, margin, vw - coachWidth - margin)
    top = spotBottom + gap
  } else if (fitsLeft) {
    placement = "left"
    left = spotLeft - gap - coachWidth
    top = clamp(spotCenterY - coachHeight / 2, margin, vh - coachHeight - margin)
  } else if (fitsTop) {
    placement = "top"
    left = clamp(spotCenterX - coachWidth / 2, margin, vw - coachWidth - margin)
    top = spotTop - gap - coachHeight
  } else {
    placement = "center"
    left = clamp((vw - coachWidth) / 2, margin, vw - coachWidth - margin)
    top = clamp(vh - coachHeight - margin, margin, vh - coachHeight - margin)
  }

  const arrowOffset =
    placement === "right" || placement === "left"
      ? clamp(spotCenterY - top, 24, Math.max(24, coachHeight - 24))
      : clamp(spotCenterX - left, 24, Math.max(24, coachWidth - 24))

  return { left, top, placement, arrowOffset }
}

export default function GuideTour({
  connected,
  destination,
  onNavigate,
  onClose,
}: {
  connected: boolean
  destination: string
  onNavigate: (destination: Destination) => void
  onClose: () => void
}) {
  const [stepIndex, setStepIndex] = useState<number | null>(null)
  const headingId = useId()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const shadeRef = useRef<HTMLDivElement>(null)
  const coachRef = useRef<HTMLElement>(null)
  const steps = tourSteps(connected)
  const step = stepIndex === null ? null : steps[stepIndex]
  const targetSelector = step && step.destination === destination ? step.target : undefined
  const isLastStep = stepIndex === steps.length - 1

  const openStep = (next: number) => {
    setStepIndex(next)
    onNavigate(steps[next].destination)
  }

  useEffect(() => {
    if (stepIndex !== null) headingRef.current?.focus({ preventScroll: true })
  }, [stepIndex])

  useEffect(() => {
    if (stepIndex === null) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose()
    }
    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [stepIndex, onClose])

  useEffect(() => {
    const shade = shadeRef.current
    const coach = coachRef.current
    if (!targetSelector || !shade || !coach) {
      if (coach) {
        coach.dataset.placement = "center"
        coach.style.left = ""
        coach.style.top = ""
      }
      return
    }

    const padding = 8
    let frame = 0
    let activeTarget: HTMLElement | undefined
    let scrolledTarget: HTMLElement | undefined
    let prevKey = ""

    const updateSpotlight = () => {
      frame = requestAnimationFrame(updateSpotlight)
      const targets = Array.from(document.querySelectorAll<HTMLElement>(targetSelector))
      const target = targets.find((item) => item.getClientRects().length > 0)

      if (activeTarget !== target) {
        activeTarget?.removeAttribute("data-guide-spotlight")
        target?.setAttribute("data-guide-spotlight", "")
        activeTarget = target
      }

      if (target && scrolledTarget !== target) {
        scrolledTarget = target
        const rect = target.getBoundingClientRect()
        const outOfView = rect.top < 64 || rect.bottom > window.innerHeight - 64
        if (outOfView) {
          target.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" })
        }
      }

      const bounds = target?.getBoundingClientRect()
      if (shade.hidden === Boolean(bounds)) shade.hidden = !bounds

      if (!bounds) {
        if (prevKey !== "none") {
          prevKey = "none"
          coach.dataset.placement = "center"
          coach.style.left = ""
          coach.style.top = ""
        }
        return
      }

      const coachRect = coach.getBoundingClientRect()
      const key = [
        Math.round(bounds.left),
        Math.round(bounds.top),
        Math.round(bounds.width),
        Math.round(bounds.height),
        Math.round(coachRect.width),
        Math.round(coachRect.height),
        window.innerWidth,
        window.innerHeight,
      ].join(",")

      if (key === prevKey) return
      prevKey = key

      Object.assign(shade.style, {
        left: `${bounds.left - padding}px`,
        top: `${bounds.top - padding}px`,
        width: `${bounds.width + padding * 2}px`,
        height: `${bounds.height + padding * 2}px`,
      })

      const pos = computePopoverPosition(
        bounds,
        coachRect.width || 348,
        coachRect.height || 196,
        padding,
      )
      coach.dataset.placement = pos.placement
      coach.style.left = `${Math.round(pos.left)}px`
      coach.style.top = `${Math.round(pos.top)}px`
      coach.style.setProperty("--guide-arrow-offset", `${Math.round(pos.arrowOffset)}px`)
    }

    updateSpotlight()
    return () => {
      cancelAnimationFrame(frame)
      activeTarget?.removeAttribute("data-guide-spotlight")
      shade.hidden = true
    }
  }, [targetSelector])

  if (!step || stepIndex === null) {
    return (
      <Modal title="Chào mừng đến với StudyFlow AI" close={onClose}>
        <div className="guide-welcome">
          <div className="guide-welcome-badge">
            <Compass size={16} aria-hidden="true" />
            <span>Hướng dẫn tương tác · 6 bước ngắn</span>
          </div>
          <p className="guide-welcome-lead">
            Khám phá nhanh các khu vực chính ngay trên giao diện thật để nắm cách lập lịch, luyện
            tập và học cùng AI trong chưa đầy 1 phút.
          </p>
          <ul className="guide-welcome-highlights">
            <li>
              <CalendarDays size={16} aria-hidden="true" />
              <span>Lập lịch tự động, không trùng giờ bận</span>
            </li>
            <li>
              <BookOpen size={16} aria-hidden="true" />
              <span>Tạo đề kiểm tra & chấm điểm chuẩn xác</span>
            </li>
            <li>
              <Sparkles size={16} aria-hidden="true" />
              <span>Hỏi đáp bám sát tài liệu kèm trích dẫn trang</span>
            </li>
          </ul>
        </div>
        <div className="guide-tour-actions">
          <Button className="secondary" onClick={onClose}>
            Để sau
          </Button>
          <Button className="guide-tour-primary" onClick={() => openStep(0)}>
            <span>Bắt đầu tham quan</span>
            <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </div>
      </Modal>
    )
  }

  return (
    <>
      <div ref={shadeRef} className="guide-tour-shade" aria-hidden="true" hidden />
      <aside
        ref={coachRef}
        className="guide-tour-coach"
        data-placement="center"
        aria-labelledby={headingId}
      >
        <div className="guide-tour-header">
          <span className="guide-tour-pill">
            Bước {stepIndex + 1} / {steps.length}
          </span>
          <div className="guide-tour-dots" aria-hidden="true">
            {steps.map((item, index) => (
              <span
                key={item.title}
                className={
                  index < stepIndex
                    ? "guide-tour-dot is-done"
                    : index === stepIndex
                      ? "guide-tour-dot is-active"
                      : "guide-tour-dot"
                }
              />
            ))}
          </div>
          <button
            type="button"
            className="guide-tour-close"
            onClick={onClose}
            aria-label="Đóng hướng dẫn"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <div className="guide-tour-step">
          <h2 id={headingId} ref={headingRef} tabIndex={-1}>
            {step.title}
          </h2>
          <p>{step.description}</p>

          {!targetSelector && (
            <Button
              className="secondary guide-tour-return"
              onClick={() => onNavigate(step.destination)}
            >
              Về trang của bước này
            </Button>
          )}
        </div>

        <div className="guide-tour-actions">
          <Button
            className="secondary"
            disabled={stepIndex === 0}
            onClick={() => openStep(stepIndex - 1)}
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Quay lại</span>
          </Button>
          <Button
            className="guide-tour-primary"
            onClick={isLastStep ? onClose : () => openStep(stepIndex + 1)}
          >
            <span>{isLastStep ? "Hoàn tất" : "Tiếp theo"}</span>
            {isLastStep ? (
              <Check size={15} aria-hidden="true" />
            ) : (
              <ArrowRight size={15} aria-hidden="true" />
            )}
          </Button>
        </div>
      </aside>
    </>
  )
}
