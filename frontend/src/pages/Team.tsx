import {
  ArrowRight,
  BookOpen,
  BrainCircuit,
  CalendarDays,
  Compass,
  Cpu,
  GitBranch,
  HeartHandshake,
  House,
  Layers,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react"
import Button from "../components/ui/Button"
import Card from "../components/ui/Card"
import TeamMemberCard from "../features/team/TeamMemberCard"
import {
  BRAND_NUMBERS,
  PROJECT_TECHNOLOGIES,
  REPOSITORY_URL,
  TEAM_MEMBERS,
  TEAM_VALUES,
} from "../features/team/teamData"

type TeamPageProps = {
  onNavigateAssistant: () => void
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

function StatIcon({ index }: { index: number }) {
  if (index === 0) return <Users size={18} aria-hidden="true" />
  if (index === 1) return <Layers size={18} aria-hidden="true" />
  return <Compass size={18} aria-hidden="true" />
}

function ValueIcon({ valueKey }: { valueKey: string }) {
  if (valueKey === "human-centered")
    return <HeartHandshake size={16} aria-hidden="true" />
  if (valueKey === "trustworthy-ai")
    return <ShieldCheck size={16} aria-hidden="true" />
  if (valueKey === "engineering-care")
    return <Compass size={16} aria-hidden="true" />
  return <Sparkles size={16} aria-hidden="true" />
}

export default function Team({
  onNavigateAssistant,
  onNavigatePlanner,
  onNavigateStudy,
}: TeamPageProps) {
  return (
    <div className="about-page">
      {/* 1. Compact project statistics */}
      <section className="about-stats-grid" aria-label="Thông số dự án">
        {BRAND_NUMBERS.map((item, idx) => (
          <Card key={item.label} className="about-stat-card">
            <div className="about-stat-icon">
              <StatIcon index={idx} />
            </div>
            <div className="about-stat-body">
              <span className="about-stat-value">{item.value}</span>
              <span className="about-stat-label">{item.label}</span>
            </div>
          </Card>
        ))}
      </section>

      {/* 2. Development team */}
      <section className="about-section" aria-labelledby="about-team-heading">
        <div className="about-section-head">
          <h2 id="about-team-heading" className="about-section-title">
            Đội ngũ phát triển
          </h2>
        </div>
        <div className="about-members-grid">
          {TEAM_MEMBERS.map((member) => (
            <TeamMemberCard key={member.id} member={member} />
          ))}
        </div>
      </section>

      {/* 3. Project story and values */}
      <section className="about-section" aria-labelledby="about-story-heading">
        <Card className="about-story-card">
          <div className="card-heading">
            <h2 id="about-story-heading" className="about-section-title">
              Về StudyFlow AI
            </h2>
          </div>
          <p className="about-story-desc">
            StudyFlow AI là không gian học tập thông minh được xây dựng bởi sinh
            viên, kết nối lập kế hoạch, đánh giá kiến thức và học cùng AI trong
            một trải nghiệm thống nhất.
          </p>
          <ul className="about-values-grid" aria-label="Giá trị cốt lõi">
            {TEAM_VALUES.map((val) => (
              <li key={val.key} className="about-value-item">
                <span className="about-value-icon">
                  <ValueIcon valueKey={val.key} />
                </span>
                <span>{val.title}</span>
              </li>
            ))}
          </ul>
          <div className="about-story-actions">
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-secondary about-repo-link"
            >
              <GitBranch size={15} aria-hidden="true" />
              <span>Xem mã nguồn trên GitHub</span>
            </a>
          </div>
        </Card>
      </section>

      {/* 4. Product navigation */}
      <section className="about-section" aria-labelledby="about-nav-heading">
        <div className="about-section-head">
          <h2 id="about-nav-heading" className="about-section-title">
            Khám phá ứng dụng
          </h2>
        </div>
        <div className="about-nav-grid">
          <Card className="about-nav-card">
            <div className="about-nav-head">
              <House size={18} aria-hidden="true" />
              <h3>Trang chủ</h3>
            </div>
            <p>
              Trò chuyện với trợ lý AI, xem tóm tắt công việc hôm nay và điều
              hướng nhanh.
            </p>
            <Button className="btn btn-secondary" onClick={onNavigateAssistant}>
              <span>Mở Trang chủ</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Button>
          </Card>

          <Card className="about-nav-card">
            <div className="about-nav-head">
              <CalendarDays size={18} aria-hidden="true" />
              <h3>Lập kế hoạch</h3>
            </div>
            <p>
              Quản lý công việc, khung giờ bận và duyệt đề xuất lịch học theo
              tuần hoặc tháng.
            </p>
            <Button className="btn btn-secondary" onClick={onNavigatePlanner}>
              <span>Mở Lập kế hoạch</span>
              <ArrowRight size={14} aria-hidden="true" />
            </Button>
          </Card>

          <Card className="about-nav-card">
            <div className="about-nav-head">
              <BookOpen size={18} aria-hidden="true" />
              <h3>Học tập</h3>
            </div>
            <p>
              Đánh giá kiến thức từ tài liệu, nhận gợi ý ôn tập và học cùng AI
              theo từng bước.
            </p>
            <div className="about-study-actions">
              <Button
                className="btn btn-secondary"
                onClick={() => onNavigateStudy("assessment")}
              >
                <BrainCircuit size={14} aria-hidden="true" />
                <span>Đánh giá kiến thức</span>
              </Button>
              <Button
                className="btn btn-secondary"
                onClick={() => onNavigateStudy("learning")}
              >
                <Sparkles size={14} aria-hidden="true" />
                <span>Học cùng AI</span>
              </Button>
            </div>
          </Card>
        </div>
      </section>

      {/* 5. Technology stack */}
      <section className="about-section" aria-labelledby="about-tech-heading">
        <Card className="about-tech-card">
          <div className="card-heading">
            <h2 id="about-tech-heading" className="about-section-title">
              Công nghệ sử dụng
            </h2>
          </div>
          <ul className="about-tech-chips" aria-label="Công nghệ của StudyFlow AI">
            {PROJECT_TECHNOLOGIES.map((tech) => (
              <li key={tech} className="about-tech-chip">
                <Cpu size={14} aria-hidden="true" />
                <span>{tech}</span>
              </li>
            ))}
          </ul>
        </Card>
      </section>
    </div>
  )
}
