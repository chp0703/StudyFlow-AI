import { ArrowDown, ArrowRight, BookOpen, Calendar, Sparkles } from "lucide-react"
import { BRAND_NUMBERS } from "./teamData"

type TeamHeroProps = {
  onExploreTeam: () => void
  onExploreStory: () => void
}

const PILLAR_NODES = [
  {
    code: "01",
    label: "Lập kế hoạch thông minh",
    detail: "Tự động né giờ bận & xếp lịch học tối ưu",
    icon: Calendar,
  },
  {
    code: "02",
    label: "Đánh giá & Ôn tập thích ứng",
    detail: "Chẩn đoán lỗ hổng kiến thức theo giáo trình",
    icon: BookOpen,
  },
  {
    code: "03",
    label: "Học cùng AI hằng ngày",
    detail: "Hỏi đáp kèm trích dẫn trang & gợi ý từng bước",
    icon: Sparkles,
  },
] as const

export default function TeamHero({
  onExploreTeam,
  onExploreStory,
}: TeamHeroProps) {
  return (
    <section className="team-hero" aria-labelledby="team-hero-heading">
      <div className="team-hero-ambient" aria-hidden="true" />
      <div className="team-hero-grid-bg" aria-hidden="true" />

      <div className="team-hero-inner">
        <div className="team-hero-copy">
          <span className="team-hero-badge" data-hero-stagger>
            <Sparkles size={14} aria-hidden="true" />
            <span>FIT@HCMUS · Nhóm 3 · StudyFlow AI</span>
          </span>

          <h1
            id="team-hero-heading"
            className="team-hero-title"
            data-team-heading
            tabIndex={-1}
          >
            <span className="team-hero-line-wrap">
              <span className="team-hero-line" data-hero-line>
                Sáu con người.
              </span>
            </span>
            <span className="team-hero-line-wrap">
              <span
                className="team-hero-line team-hero-line--accent"
                data-hero-line
              >
                Một tầm nhìn.
              </span>
            </span>
          </h1>

          <p className="team-hero-description" data-hero-stagger>
            Được xây dựng bởi những sinh viên tin rằng công nghệ có thể giúp việc
            học trở nên chủ động, minh bạch nguồn gốc và luôn nằm trong tầm kiểm
            soát của mỗi người.
          </p>

          <div className="team-hero-actions" data-hero-stagger>
            <button
              type="button"
              className="team-btn team-btn-primary"
              onClick={onExploreTeam}
            >
              <span>Khám phá đội ngũ</span>
              <ArrowDown
                size={16}
                className="team-btn-icon"
                aria-hidden="true"
              />
            </button>
            <button
              type="button"
              className="team-btn team-btn-secondary"
              onClick={onExploreStory}
            >
              <span>Câu chuyện sản phẩm</span>
              <ArrowRight
                size={16}
                className="team-btn-icon"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        <div className="team-hero-showcase" data-hero-visual aria-hidden="true">
          <div className="team-pillar-stack">
            {PILLAR_NODES.map((node) => {
              const Icon = node.icon
              return (
                <div key={node.code} className="team-pillar-item">
                  <span className="team-pillar-icon">
                    <Icon size={17} />
                  </span>
                  <div className="team-pillar-text">
                    <div className="team-pillar-top">
                      <span className="team-pillar-code">{node.code}</span>
                      <strong className="team-pillar-title">{node.label}</strong>
                    </div>
                    <p className="team-pillar-detail">{node.detail}</p>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      </div>

      <div className="team-hero-numbers" data-brand-numbers>
        {BRAND_NUMBERS.map((item) => (
          <div key={item.label} className="team-hero-stat">
            <span
              className="team-hero-stat-value"
              data-count-to={item.numericValue}
            >
              {item.value}
            </span>
            <span className="team-hero-stat-label">{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
