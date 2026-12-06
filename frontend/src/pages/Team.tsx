import { useRef } from "react"
import {
  ArrowRight,
  Compass,
  GitBranch,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
} from "lucide-react"
import ProductJourney from "../features/team/ProductJourney"
import TeamHero from "../features/team/TeamHero"
import TeamMemberCard from "../features/team/TeamMemberCard"
import {
  BRAND_NUMBERS,
  PROJECT_TECHNOLOGIES,
  REPOSITORY_URL,
  TEAM_MEMBERS,
  TEAM_VALUES,
} from "../features/team/teamData"
import { useTeamAnimations } from "../features/team/useTeamAnimations"

type TeamPageProps = {
  onNavigateAssistant: () => void
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

function ValueIcon({ valueKey }: { valueKey: string }) {
  if (valueKey === "human-centered")
    return <HeartHandshake size={18} aria-hidden="true" />
  if (valueKey === "trustworthy-ai")
    return <ShieldCheck size={18} aria-hidden="true" />
  if (valueKey === "engineering-care")
    return <Compass size={18} aria-hidden="true" />
  return <Sparkles size={18} aria-hidden="true" />
}

export default function Team({
  onNavigateAssistant,
  onNavigatePlanner,
  onNavigateStudy,
}: TeamPageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const storyRef = useRef<HTMLElement>(null)
  const membersRef = useRef<HTMLElement>(null)

  useTeamAnimations(containerRef)

  const scrollToSection = (target: HTMLElement | null) => {
    if (!target) return
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches
    target.scrollIntoView({
      behavior: reduced ? "auto" : "smooth",
      block: "start",
    })
  }

  return (
    <div ref={containerRef} className="team-page">
      <TeamHero
        onExploreTeam={() => scrollToSection(membersRef.current)}
        onExploreStory={() => scrollToSection(storyRef.current)}
      />

      {/* SECTION B — EDITORIAL BRAND NUMBERS */}
      <section
        className="team-section team-numbers"
        aria-label="Những con số cốt lõi"
        data-reveal-section
      >
        <div className="team-numbers-strip">
          {BRAND_NUMBERS.map((item) => (
            <div key={item.label} className="team-number-item">
              <span
                className="team-number-value"
                data-count-target={item.numericValue}
              >
                {item.value}
              </span>
              <span className="team-number-label">{item.label}</span>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION C — OUR STORY */}
      <section
        ref={storyRef}
        id="team-story"
        className="team-section team-story"
        aria-labelledby="team-story-heading"
        data-reveal-section
      >
        <div className="team-story-layout">
          <div className="team-story-lead">
            <p className="team-section-eyebrow">OUR STORY</p>
            <h2 id="team-story-heading" className="team-section-title">
              Từ những trăn trở của sinh viên,
              <br />
              đến một cách học tốt hơn.
            </h2>
            <blockquote className="team-story-manifesto">
              Công nghệ tốt không thay thế tư duy của con người. Công nghệ tốt
              giúp con người đưa ra những quyết định tốt hơn.
            </blockquote>
          </div>

          <div className="team-story-narrative">
            <p>
              StudyFlow AI bắt đầu từ một câu hỏi đơn giản: Làm thế nào để việc
              học trở nên có tổ chức, hiệu quả và phù hợp hơn với từng sinh
              viên?
            </p>
            <p>
              Xuất phát từ những khó khăn mà chính chúng tôi trải qua trong quá
              trình học đại học, sáu thành viên đã cùng nhau phát triển một
              không gian học tập thông minh, kết nối lập kế hoạch, đánh giá kiến
              thức và học cùng trí tuệ nhân tạo trong một trải nghiệm thống
              nhất.
            </p>

            <svg
              className="team-story-ribbon"
              viewBox="0 0 420 64"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 46 C 92 46, 118 18, 210 18 C 302 18, 328 42, 412 22"
                stroke="var(--primary)"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <circle cx="8" cy="46" r="4" fill="var(--primary)" />
              <circle cx="210" cy="18" r="5" fill="var(--purple)" />
              <circle cx="412" cy="22" r="4" fill="var(--teal)" />
            </svg>
          </div>
        </div>
      </section>

      {/* SECTION D — CONNECTED LEARNING JOURNEY */}
      <ProductJourney
        onNavigatePlanner={onNavigatePlanner}
        onNavigateStudy={onNavigateStudy}
      />

      {/* SECTION E — MEET THE TEAM */}
      <section
        ref={membersRef}
        id="team-members"
        className="team-section team-members"
        aria-labelledby="team-members-heading"
        data-reveal-section
      >
        <div className="team-section-header">
          <p className="team-section-eyebrow">OUR TEAM</p>
          <h2 id="team-members-heading" className="team-section-title">
            Những người tạo nên StudyFlow AI.
          </h2>
          <p className="team-section-desc">
            Sáu thành viên với những thế mạnh khác nhau, cùng hướng đến một mục
            tiêu chung: xây dựng trải nghiệm học tập thông minh, đáng tin cậy và
            lấy sinh viên làm trung tâm.
          </p>
        </div>

        <div className="team-members-grid" data-team-grid>
          {TEAM_MEMBERS.map((member) => (
            <TeamMemberCard key={member.id} member={member} />
          ))}
        </div>
      </section>

      {/* SECTION F — BRAND VALUES */}
      <section
        className="team-section team-values"
        aria-labelledby="team-values-heading"
        data-reveal-section
      >
        <div className="team-values-layout">
          <div className="team-values-lead">
            <p className="team-section-eyebrow">VALUES &amp; PRINCIPLES</p>
            <h2 id="team-values-heading" className="team-section-title">
              Những giá trị định hướng cách chúng tôi xây dựng sản phẩm.
            </h2>
          </div>

          <div className="team-values-list">
            {TEAM_VALUES.map((val) => (
              <article key={val.key} className="team-value-row">
                <div className="team-value-icon">
                  <ValueIcon valueKey={val.key} />
                </div>
                <div className="team-value-body">
                  <h3 className="team-value-title">{val.title}</h3>
                  <p className="team-value-desc">{val.description}</p>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* SECTION G — TECHNOLOGY SHOWCASE */}
      <section
        className="team-section team-tech"
        aria-label="Nền tảng công nghệ"
        data-reveal-section
      >
        <p className="team-tech-label">
          Nền tảng công nghệ sử dụng trong dự án
        </p>
        <ul className="team-tech-strip" aria-label="Công nghệ của StudyFlow AI">
          {PROJECT_TECHNOLOGIES.map((tech) => (
            <li key={tech} className="team-tech-name">
              {tech}
            </li>
          ))}
        </ul>
      </section>

      {/* SECTION H — FINAL BRAND EXPERIENCE */}
      <section
        className="team-closing"
        aria-labelledby="team-closing-heading"
        data-reveal-section
      >
        <div className="team-closing-ambient" aria-hidden="true" />
        <div className="team-closing-inner">
          <p className="team-closing-eyebrow">STUDYFLOW AI</p>
          <h2 id="team-closing-heading" className="team-closing-title">
            Học thông minh hơn.
            <br />
            Tiến xa hơn.
          </h2>
          <p className="team-closing-desc">
            Được xây dựng bởi sinh viên. Dành cho sinh viên.
          </p>
          <p className="team-closing-tagline">Plan with AI. Stay in control.</p>
          <div className="team-closing-actions">
            <button
              type="button"
              className="team-btn team-btn-primary"
              onClick={onNavigateAssistant}
            >
              <span>Bắt đầu cùng StudyFlow AI</span>
              <ArrowRight
                size={16}
                className="team-btn-icon"
                aria-hidden="true"
              />
            </button>
            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="team-btn team-btn-ghost"
            >
              <GitBranch size={16} aria-hidden="true" />
              <span>Xem mã nguồn trên GitHub</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  )
}
