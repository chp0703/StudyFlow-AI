import { useState } from "react"
import {
  ArrowRight,
  BrainCircuit,
  CalendarDays,
  CheckCircle2,
  Compass,
  Keyboard,
  Play,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import Button from "../components/ui/Button"

type GuideTab = "planner" | "assessment" | "learning"

const FEATURE_GUIDES: Array<{
  id: GuideTab
  tag: string
  title: string
  summary: string
  accent: string
  icon: typeof CalendarDays
  steps: string[]
  demoSteps: string[]
  cta: string
  target: "planner" | "study"
}> = [
  {
    id: "planner",
    tag: "01 · Lập lịch",
    title: "Lập kế hoạch thông minh",
    summary: "Chuyển hạn nộp và giờ bận thành lịch tuần thực tế, không xếp trùng.",
    accent: "planner",
    icon: CalendarDays,
    steps: [
      "Nhập môn học, thời lượng và hạn nộp bằng câu tiếng Việt tự nhiên.",
      "Khai báo các khung giờ bận cố định để hệ thống tự động né tránh.",
      "Xem trước đề xuất và chỉ lưu khi bạn bấm Xác nhận.",
    ],
    demoSteps: [
      "Nhập câu lệnh mẫu tại thanh điều chỉnh lịch ở trang Lập kế hoạch.",
      "Thêm khung giờ bận minh họa để xem lịch tự tránh trùng giờ.",
      "Xem thẻ đề xuất thay đổi rồi bấm Duyệt hoặc Từ chối.",
    ],
    cta: "Mở Lập kế hoạch",
    target: "planner",
  },
  {
    id: "assessment",
    tag: "02 · Đánh giá",
    title: "Đánh giá kiến thức",
    summary: "Sinh câu hỏi từ chính tài liệu, duyệt thủ công và chấm điểm minh bạch.",
    accent: "assessment",
    icon: BrainCircuit,
    steps: [
      "Tải lên giáo trình PDF, TXT hoặc Markdown trong mục Đánh giá kiến thức.",
      "Tạo bộ câu hỏi nháp và tự tay duyệt những câu muốn đưa vào bài thi.",
      "Nộp bài để chấm điểm chuẩn xác và nhận đề xuất ôn lại phần còn yếu.",
    ],
    demoSteps: [
      "Mở mục Đánh giá kiến thức trong trang Học tập để thử đề mẫu.",
      "Chọn phương án và bấm Kiểm tra đáp án để xem giải thích chi tiết.",
      "Hoàn thành câu cuối để xem thống kê kết quả minh họa.",
    ],
    cta: "Mở Học tập",
    target: "study",
  },
  {
    id: "learning",
    tag: "03 · Tự học AI",
    title: "Học cùng AI hằng ngày",
    summary: "Hỏi đáp bám sát tài liệu có số trang trích dẫn và gợi ý 3 mức độ.",
    accent: "learning",
    icon: Sparkles,
    steps: [
      "Chọn tài liệu đã ở trạng thái Sẵn sàng để mở phiên tự học mới.",
      "Đặt câu hỏi và bấm vào thẻ trích dẫn để kiểm tra đúng trang gốc.",
      "Dùng Gợi ý từng bước (1 → 3) khi muốn tự giải; duyệt tóm tắt khi kết thúc.",
    ],
    demoSteps: [
      "Chọn thẻ Học cùng AI trong trang Học tập để xem tài liệu minh họa.",
      "Thử đặt câu hỏi mẫu và bấm xem gợi ý từng bước không lộ đáp án sớm.",
      "Kết nối tài khoản ở chế độ API để tải tài liệu cá nhân và hỏi AI thật.",
    ],
    cta: "Mở Học tập",
    target: "study",
  },
]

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
  const [activeTab, setActiveTab] = useState<GuideTab>("planner")
  const activeGuide = FEATURE_GUIDES.find((g) => g.id === activeTab) ?? FEATURE_GUIDES[0]
  const ActiveIcon = activeGuide.icon
  const activeSteps = connected ? activeGuide.steps : activeGuide.demoSteps

  const openTarget = (target: "planner" | "study") => {
    if (target === "planner") onOpenPlanner()
    else onOpenStudy()
  }

  return (
    <div className="guide-page">
      <section className="guide-hero" aria-labelledby="guide-start">
        <div className="guide-hero-shapes" aria-hidden="true">
          <span className="guide-orb guide-orb--one" />
          <span className="guide-orb guide-orb--two" />
          <div className="guide-hero-grid" />
        </div>

        <div className="guide-hero-copy">
          <span className="guide-eyebrow">
            <Compass size={14} aria-hidden="true" />
            Trung tâm hướng dẫn · StudyFlow AI
          </span>
          <h2 id="guide-start">Làm chủ không gian học tập chỉ trong 1 phút</h2>
          <p>
            {connected
              ? "Ba bước cốt lõi — Lập lịch, Đánh giá và Học cùng AI — tất cả đều hiển thị bản xem trước và chờ bạn xác nhận."
              : "Bạn đang trải nghiệm chế độ Demo với dữ liệu mẫu. Bấm chạy hướng dẫn tương tác hoặc chọn nhanh một tính năng bên dưới."}
          </p>
          <div className="guide-intro-actions">
            <Button className="guide-intro-primary" onClick={onReplayTour}>
              <Play size={15} aria-hidden="true" />
              <span>Bắt đầu tour tương tác</span>
            </Button>
            <Button className="secondary" onClick={onOpenPlanner}>
              <span>Mở Lập kế hoạch</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>
        </div>

        <div className="guide-hero-stage" aria-hidden="true">
          <div className="guide-stage-ring" />
          <div className="guide-stage-card guide-stage-card--a">
            <CalendarDays size={18} />
            <span>Không trùng giờ</span>
          </div>
          <div className="guide-stage-card guide-stage-card--b">
            <BrainCircuit size={18} />
            <span>Chấm chuẩn xác</span>
          </div>
          <div className="guide-stage-card guide-stage-card--c">
            <Sparkles size={18} />
            <span>Trích dẫn trang</span>
          </div>
        </div>
      </section>

      <section className="guide-explorer" aria-label="Hướng dẫn nhanh từng tính năng">
        <div className="guide-explorer-tabs" role="tablist" aria-label="Chọn tính năng">
          {FEATURE_GUIDES.map((item) => {
            const Icon = item.icon
            const selected = item.id === activeTab
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`guide-tab-card guide-tab-card--${item.accent}${selected ? " is-active" : ""}`}
                onClick={() => setActiveTab(item.id)}
              >
                <div className="guide-tab-top">
                  <span className="guide-tab-icon">
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="guide-tab-tag">{item.tag}</span>
                </div>
                <h3>{item.title}</h3>
                <p>{item.summary}</p>
              </button>
            )
          })}
        </div>

        <div className={`guide-detail-panel guide-detail-panel--${activeGuide.accent}`} role="tabpanel">
          <div className="guide-detail-head">
            <div className="guide-detail-title">
              <span className="guide-detail-badge">
                <ActiveIcon size={18} aria-hidden="true" />
              </span>
              <div>
                <h3>{activeGuide.title}</h3>
                <p>{activeGuide.summary}</p>
              </div>
            </div>
            <Button className="guide-intro-primary" onClick={() => openTarget(activeGuide.target)}>
              <span>{activeGuide.cta}</span>
              <ArrowRight size={15} aria-hidden="true" />
            </Button>
          </div>

          <ol className="guide-detail-steps">
            {activeSteps.map((stepText, idx) => (
              <li key={stepText}>
                <span className="guide-step-num">0{idx + 1}</span>
                <span className="guide-step-text">{stepText}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <div className="guide-footer-grid">
        <aside className="guide-note" aria-labelledby="guide-draft">
          <div className="guide-note-icon" aria-hidden="true">
            <ShieldCheck size={20} />
          </div>
          <div>
            <h2 id="guide-draft">Mọi thay đổi đều chờ bạn xác nhận</h2>
            <p>
              AI không bao giờ tự ý sửa lịch hay lưu kết quả. Khi có thao tác chờ, chọn{" "}
              <strong>Xem lại bản nháp</strong> để duyệt hoặc hủy trước khi gửi lệnh mới.
            </p>
          </div>
        </aside>

        <aside className="guide-note guide-note--tips" aria-labelledby="guide-tips">
          <div className="guide-note-icon" aria-hidden="true">
            <Keyboard size={20} />
          </div>
          <div>
            <h2 id="guide-tips">Mẹo thao tác nhanh</h2>
            <p>
              <CheckCircle2 size={14} className="guide-inline-icon" aria-hidden="true" /> Nhấn{" "}
              <kbd>Esc</kbd> để đóng tour nhanh, hoặc đổi giao diện <strong>Sáng / Tối</strong>{" "}
              ngay trên thanh trên cùng.
            </p>
          </div>
        </aside>
      </div>
    </div>
  )
}
