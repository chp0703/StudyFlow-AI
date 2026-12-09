import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  CircleHelp,
  Sparkles,
} from "lucide-react"
import Button from "../components/ui/Button"
import Card from "../components/ui/Card"

export default function Guide({
  connected,
  onOpenPlanner,
  onOpenStudy,
  onReplayTour,
}: {
  connected: boolean
  onOpenPlanner: () => void
  onOpenStudy: () => void
  onReplayTour: () => void
}) {
  return (
    <div className="guide-page">
      <section className="guide-intro" aria-labelledby="guide-start">
        <div>
          <h2 id="guide-start">Bắt đầu với StudyFlow</h2>
          <p>
            {connected
              ? "Lên lịch vào thời gian còn trống, kiểm tra kiến thức hoặc học sâu hơn từ tài liệu đã chọn."
              : "Bạn đang dùng bản mẫu. Hãy thử lập kế hoạch hoặc khám phá các bài học minh họa. Tải tài liệu, sử dụng AI và đồng bộ tài khoản cần chế độ kết nối."}
          </p>
          <div className="guide-intro-actions">
            <Button onClick={onOpenPlanner}>
              Mở Lập kế hoạch <ArrowRight size={16} aria-hidden="true" />
            </Button>
            <Button className="secondary" onClick={onReplayTour}>
              Xem lại hướng dẫn từng bước
            </Button>
          </div>
        </div>
        <div className="guide-intro-art" aria-hidden="true">
          <CalendarDays />
          <BookOpen />
          <Sparkles />
        </div>
      </section>

      <div className="guide-features">
        <Card
          className="guide-feature guide-feature--planner"
          title="Lập kế hoạch"
          action={
            <CalendarDays
              className="guide-feature-icon"
              size={22}
              aria-hidden="true"
            />
          }
        >
          <p>Dành thời gian cho từng công việc và xem lịch học của bạn.</p>
          <ol>
            <li>
              Thêm công việc với giờ bắt đầu, thời lượng và hạn hoàn thành.
            </li>
            <li>Thêm các khoảng thời gian bận để Planner tránh xếp trùng.</li>
            <li>
              Chọn <strong>Tìm giờ học</strong>, xem đề xuất rồi xác nhận lịch.
            </li>
          </ol>
        </Card>

        <Card
          className="guide-feature guide-feature--assessment"
          title="Đánh giá kiến thức"
          action={
            <BrainCircuit
              className="guide-feature-icon"
              size={22}
              aria-hidden="true"
            />
          }
        >
          <p>Kiểm tra phần đã hiểu và tìm chủ đề cần ôn lại.</p>
          <ol>
            <li>
              Trong <strong>Học tập</strong>, chọn{" "}
              <strong>Đánh giá kiến thức</strong>.
            </li>
            {connected ? (
              <>
                <li>
                  Tải tài liệu, tạo bộ câu hỏi và duyệt những câu muốn dùng.
                </li>
                <li>Làm bài, xem kết quả và chọn nội dung cần ôn lại.</li>
              </>
            ) : (
              <li>Chọn chủ đề mẫu, làm bài và xem kết quả minh họa.</li>
            )}
          </ol>
          <Button className="secondary" onClick={onOpenStudy}>
            Mở Học tập <ArrowRight size={16} aria-hidden="true" />
          </Button>
        </Card>

        <Card
          className="guide-feature guide-feature--learning"
          title="Học cùng AI"
          action={
            <Sparkles
              className="guide-feature-icon"
              size={22}
              aria-hidden="true"
            />
          }
        >
          <p>Hỏi về tài liệu, xin gợi ý và xem lại những gì đã học.</p>
          <ol>
            <li>
              Trong <strong>Học tập</strong>, chọn <strong>Học cùng AI</strong>.
            </li>
            {connected ? (
              <>
                <li>
                  Thêm tài liệu, chờ xử lý rồi bắt đầu phiên học với tài liệu đã
                  chọn.
                </li>
                <li>
                  Đặt câu hỏi, xem trích dẫn hoặc xin gợi ý. Xem lại tóm tắt
                  trước khi lưu kết quả phiên.
                </li>
              </>
            ) : (
              <li>
                Khám phá phiên học minh họa và thử luồng hỏi hoặc xin gợi ý mẫu.
              </li>
            )}
          </ol>
        </Card>
      </div>

      <aside className="guide-note" aria-labelledby="guide-draft">
        <CircleHelp size={22} aria-hidden="true" />
        <div>
          <h2 id="guide-draft">Khi cần bổ sung hoặc hủy bản nháp</h2>
          <p>
            Điền thông tin Planner hỏi thêm. Nếu có thao tác đang chờ, chọn{" "}
            <strong>Xem lại bản nháp</strong> khi nút này xuất hiện, rồi xác
            nhận hoặc hủy trước khi gửi yêu cầu khác.
          </p>
        </div>
      </aside>
    </div>
  )
}
