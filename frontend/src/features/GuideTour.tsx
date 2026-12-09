import { useEffect, useId, useRef, useState } from "react"
import Button from "../components/ui/Button"
import Modal from "../components/ui/Modal"

type Destination = "Assistant" | "Planner" | "assessment" | "learning" | "Team" | "Guide"

type TourStep = {
  destination: Destination
  target: string
  title: string
  description: string
  instructions: string[]
}

function tourSteps(connected: boolean): TourStep[] {
  return [
    {
      destination: "Assistant",
      target: "#assistant-input",
      title: "Trang chủ và trợ lý",
      description: "Mở Trang chủ để xem các lối tắt và nhập yêu cầu vào ô trò chuyện với Trợ lý AI.",
      instructions: [
        "Viết việc bạn muốn làm, kèm thời lượng và thời hạn. Ví dụ: Thêm bài ôn Toán, làm trong 60 phút, hạn tối thứ Sáu.",
        "Nếu Trợ lý hỏi thêm, bổ sung thông tin còn thiếu trong cùng cuộc trò chuyện.",
        "Khi có bản nháp, xem lại nội dung trước khi xác nhận. Bạn có thể hủy nếu cần sửa yêu cầu.",
      ],
    },
    {
      destination: "Planner",
      target: "#planner-command-input",
      title: "Lập kế hoạch",
      description: "Nhập nội dung muốn lên lịch vào ô điều chỉnh lịch đang được đánh dấu.",
      instructions: [
        "Nhập tên công việc, thời lượng và hạn hoàn thành. Kiểm tra bản nháp trước khi xác nhận.",
        "Khai báo các khoảng giờ bận nếu có, ví dụ lịch lên lớp, để Planner tránh xếp trùng.",
        "Chọn Tìm giờ học ở công việc, kiểm tra giờ bắt đầu và kết thúc trong đề xuất rồi xác nhận khung giờ phù hợp.",
      ],
    },
    {
      destination: "assessment",
      target: connected ? "#study-assessment-panel .assessment-steps" : "#study-assessment-panel [role=radiogroup]",
      title: "Đánh giá kiến thức",
      description: "Dùng khu vực được đánh dấu để bắt đầu bài kiểm tra kiến thức.",
      instructions: connected
        ? [
            "Trong Học tập, chọn Đánh giá kiến thức và thêm tài liệu học tập.",
            "Chọn số lượng và dạng câu hỏi, bấm Tạo rồi rà soát các câu muốn đưa vào bài.",
            "Bắt đầu làm bài, nộp đáp án rồi xem kết quả và những nội dung cần ôn lại.",
          ]
        : [
            "Trong Học tập, chọn Đánh giá kiến thức để mở bài Luyện tập trắc nghiệm (Demo).",
            "Chọn một đáp án, bấm Kiểm tra đáp án và đọc lời giải trước khi bấm Câu tiếp theo.",
            "Ở câu cuối, bấm Xem kết quả để xem điểm và phần cần ôn lại.",
          ],
    },
    {
      destination: "learning",
      target:
        "#study-learning-panel [data-learning-materials-tab], #study-learning-panel .learning-materials-card",
      title: "Học cùng AI",
      description: "Mở Tài liệu nếu đang dùng màn hình nhỏ. Sau đó xem tài liệu và chuyển sang Phiên học.",
      instructions: connected
        ? [
            "Trong Học tập, chọn Học cùng AI. Bấm Thêm tài liệu và chờ tài liệu xử lý xong.",
            "Chọn tài liệu rồi bấm Bắt đầu phiên học. Nhập câu hỏi cụ thể và mở trích dẫn để kiểm tra nguồn khi có.",
            "Xin gợi ý nếu bạn muốn tự giải. Cuối phiên, xem lại tóm tắt rồi lưu kết quả.",
          ]
        : [
            "Trong Học tập, chọn Học cùng AI và khám phá tài liệu minh họa.",
            "Bắt đầu phiên học mẫu, chọn câu hỏi hoặc thử yêu cầu gợi ý.",
            "Xem lại những gì đã học trong phiên mẫu. Tải tài liệu riêng và hỏi AI cần chế độ kết nối.",
          ],
    },
    {
      destination: "Team",
      target: "[data-team-heading]",
      title: "Giới thiệu",
      description: "Cuộn xuống để xem thành viên và vai trò của từng người trong dự án.",
      instructions: [
        "Xem thông tin nhóm thực hiện trên trang Giới thiệu.",
        "Khi xem xong, bấm Tiếp theo để đến trang Hướng dẫn.",
      ],
    },
    {
      destination: "Guide",
      target: ".sidebar-bottom button[aria-label=\"Cài đặt\"]",
      title: "Hướng dẫn và Cài đặt",
      description: "Bạn có thể thử mở nút Cài đặt được đánh dấu, rồi đóng để quay lại hướng dẫn.",
      instructions: [
        "Mở Hướng dẫn để tra cứu thao tác hoặc chọn Xem lại hướng dẫn từng bước để mở lại pop-up.",
        "Mở Cài đặt để xem và điều chỉnh các tùy chọn của ứng dụng.",
      ],
    },
  ]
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
    const shade = shadeRef.current
    if (!targetSelector || !shade) return

    const targets = Array.from(document.querySelectorAll<HTMLElement>(targetSelector))
    const padding = 8
    let frame = 0
    let activeTarget: HTMLElement | undefined
    let previousBounds: DOMRect | undefined

    // Follow layout animations as well as scrolling without triggering React renders.
    const updateSpotlight = () => {
      frame = requestAnimationFrame(updateSpotlight)
      const target = targets.find((item) => item.getClientRects().length > 0)
      if (activeTarget !== target) {
        activeTarget?.removeAttribute("data-guide-spotlight")
        target?.setAttribute("data-guide-spotlight", "")
        activeTarget = target
      }

      const bounds = target?.getBoundingClientRect()
      if (shade.hidden === Boolean(bounds)) shade.hidden = !bounds
      if (
        !bounds ||
        (bounds.x === previousBounds?.x &&
          bounds.y === previousBounds.y &&
          bounds.width === previousBounds.width &&
          bounds.height === previousBounds.height)
      ) return

      previousBounds = bounds
      Object.assign(shade.style, {
        left: `${bounds.left - padding}px`,
        top: `${bounds.top - padding}px`,
        width: `${bounds.width + padding * 2}px`,
        height: `${bounds.height + padding * 2}px`,
      })
    }

    updateSpotlight()
    return () => {
      cancelAnimationFrame(frame)
      targets.forEach((item) => item.removeAttribute("data-guide-spotlight"))
      shade.hidden = true
    }
  }, [targetSelector])

  if (!step || stepIndex === null) {
    return (
      <Modal title="Hướng dẫn sử dụng StudyFlow AI" close={onClose}>
        <p>
          Hướng dẫn sẽ mở từng trang và đánh dấu chỗ cần thao tác để bạn
          thử ngay trên trang đó.
        </p>
        <div className="guide-tour-actions">
          <Button className="secondary" onClick={onClose}>Bỏ qua</Button>
          <Button className="guide-tour-primary" onClick={() => openStep(0)}>
            Bắt đầu hướng dẫn
          </Button>
        </div>
      </Modal>
    )
  }

  return (
    <>
      <div ref={shadeRef} className="guide-tour-shade" aria-hidden="true" hidden />
      <aside className="guide-tour-coach" aria-labelledby={headingId}>
        <div className="guide-tour-step">
          <p className="guide-tour-progress">Bước {stepIndex + 1} / {steps.length}</p>
          <h2 id={headingId} ref={headingRef} tabIndex={-1}>{step.title}</h2>
          <p>{step.description}</p>
          {targetSelector ? (
            <Button
              className="secondary"
              onClick={() =>
                Array.from(document.querySelectorAll(targetSelector))
                  .find((target) => target.getClientRects().length > 0)
                  ?.scrollIntoView({ block: "center", inline: "nearest" })
              }
            >
              Chỉ chỗ thao tác
            </Button>
          ) : (
            <Button className="secondary" onClick={() => onNavigate(step.destination)}>
              Về trang của bước này
            </Button>
          )}
          <details key={stepIndex}>
            <summary>Cách thực hiện</summary>
            <ol>
              {step.instructions.map((instruction) => (
                <li key={instruction}>{instruction}</li>
              ))}
            </ol>
          </details>
        </div>
        <div className="guide-tour-actions">
          <Button className="secondary" onClick={onClose}>Thoát</Button>
          <Button
            className="secondary"
            disabled={stepIndex === 0}
            onClick={() => openStep(stepIndex - 1)}
          >
            Quay lại
          </Button>
          <Button
            className="guide-tour-primary"
            onClick={isLastStep ? onClose : () => openStep(stepIndex + 1)}
          >
            {isLastStep ? "Hoàn tất" : "Tiếp theo"}
          </Button>
        </div>
      </aside>
    </>
  )
}
