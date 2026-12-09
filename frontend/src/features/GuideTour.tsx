import { useEffect, useRef, useState } from "react"
import Button from "../components/ui/Button"
import Modal from "../components/ui/Modal"

function tourSteps(connected: boolean) {
  return [
    {
      title: "Trang chủ và trợ lý",
      description: "Mở Trang chủ để xem các lối tắt và nhập yêu cầu vào ô trò chuyện với Trợ lý AI.",
      instructions: [
        "Viết việc bạn muốn làm, kèm thời lượng và thời hạn. Ví dụ: Thêm bài ôn Toán, làm trong 60 phút, hạn tối thứ Sáu.",
        "Nếu Trợ lý hỏi thêm, bổ sung thông tin còn thiếu trong cùng cuộc trò chuyện.",
        "Khi có bản nháp, xem lại nội dung trước khi xác nhận. Bạn có thể hủy nếu cần sửa yêu cầu.",
      ],
    },
    {
      title: "Lập kế hoạch",
      description: "Chia việc học thành từng buổi và kiểm tra lịch trước khi xác nhận.",
      instructions: [
        "Mở Lập kế hoạch và thêm công việc. Điền tên, thời lượng và hạn hoàn thành để Planner có đủ thông tin.",
        "Khai báo các khoảng giờ bận nếu có, ví dụ lịch lên lớp, để Planner tránh xếp trùng.",
        "Chọn Tìm giờ học ở công việc, kiểm tra giờ bắt đầu và kết thúc trong đề xuất rồi xác nhận khung giờ phù hợp.",
      ],
    },
    {
      title: "Đánh giá kiến thức",
      description: "Làm bài kiểm tra để biết phần nào cần ôn lại.",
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
      title: "Học cùng AI",
      description: "Đặt câu hỏi, xin gợi ý và xem lại kết quả phiên học.",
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
      title: "Hướng dẫn, Giới thiệu và Cài đặt",
      description: "Ba mục này nằm cùng nhau ở cuối thanh bên.",
      instructions: [
        "Mở Hướng dẫn để tra cứu thao tác hoặc chọn Xem lại hướng dẫn từng bước để mở lại pop-up.",
        "Mở Giới thiệu để tìm hiểu về dự án StudyFlow AI và nhóm thực hiện.",
        "Mở Cài đặt để xem và điều chỉnh các tùy chọn của ứng dụng.",
      ],
    },
  ]
}

export default function GuideTour({
  connected,
  onClose,
}: {
  connected: boolean
  onClose: () => void
}) {
  const [stepIndex, setStepIndex] = useState(0)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const steps = tourSteps(connected)
  const step = steps[stepIndex]
  const isLastStep = stepIndex === steps.length - 1

  useEffect(() => {
    headingRef.current?.focus()
  }, [stepIndex])

  return (
    <Modal title="Hướng dẫn sử dụng StudyFlow AI" close={onClose}>
      <div className="guide-tour-step">
        <p className="guide-tour-progress">
          Bước {stepIndex + 1} / {steps.length}
        </p>
        <h3 ref={headingRef} tabIndex={-1}>
          {step.title}
        </h3>
        <p>{step.description}</p>
        <ol>
          {step.instructions.map((instruction) => (
            <li key={instruction}>{instruction}</li>
          ))}
        </ol>
      </div>
      <div className="guide-tour-actions">
        <Button className="secondary" onClick={onClose}>
          Bỏ qua
        </Button>
        <Button
          className="secondary"
          disabled={stepIndex === 0}
          onClick={() => setStepIndex(stepIndex - 1)}
        >
          Quay lại
        </Button>
        <Button
          className="guide-tour-primary"
          onClick={isLastStep ? onClose : () => setStepIndex(stepIndex + 1)}
        >
          {isLastStep ? "Hoàn tất" : "Tiếp theo"}
        </Button>
      </div>
    </Modal>
  )
}
