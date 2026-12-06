import { useRef } from "react"
import { ArrowRight, GitBranch } from "lucide-react"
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

      {/* SECTION B — BRAND NUMBERS */}
      <section
        className="team-section team-numbers"
        aria-label="Những con số cốt lõi"
        data-reveal-section
      >
        <div className="team-numbers-grid">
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
        <div className="team-story-grid">
          <div className="team-story-copy">
            <p className="team-section-eyebrow">OUR STORY</p>
            <h2 id="team-story-heading" className="team-section-title">
              Từ những khó khăn khi học tập đến một giải pháp dành cho sinh
              viên.
            </h2>
            <div className="team-story-body">
              <p>
                StudyFlow AI bắt đầu từ một câu hỏi đơn giản: Làm thế nào để việc
                học trở nên có tổ chức, hiệu quả và phù hợp hơn với từng sinh
                viên?
              </p>
              <p>
                Xuất phát từ những khó khăn mà chính chúng tôi trải qua trong
                quá trình học đại học, sáu thành viên đã cùng nhau phát triển
                một không gian học tập thông minh, kết nối lập kế hoạch, đánh
                giá kiến thức và học cùng trí tuệ nhân tạo trong một trải nghiệm
                thống nhất.
              </p>
              <p>
                Chúng tôi tin rằng công nghệ tốt không thay thế tư duy của con
                người, mà giúp con người đưa ra những quyết định tốt hơn.
              </p>
            </div>
          </div>

          <div className="team-story-visual" aria-hidden="true">
            <svg
              className="team-story-svg"
              viewBox="0 0 360 280"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <rect
                x="24"
                y="24"
                width="312"
                height="232"
                rx="20"
                className="team-story-frame"
              />
              <path
                d="M68 188 C 118 188, 126 112, 180 112 C 234 112, 242 76, 292 76"
                stroke="var(--primary)"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <path
                d="M68 206 C 128 206, 146 154, 198 154 C 246 154, 256 126, 292 126"
                stroke="var(--purple)"
                strokeWidth="1.5"
                strokeDasharray="5 5"
                strokeLinecap="round"
              />
              <circle cx="68" cy="188" r="6" fill="var(--primary)" />
              <circle cx="180" cy="112" r="7" fill="var(--purple)" />
              <circle cx="292" cy="76" r="6" fill="var(--teal)" />
              <circle cx="198" cy="154" r="5" fill="var(--indigo)" />
              <circle cx="292" cy="126" r="5" fill="var(--primary)" />
            </svg>
          </div>
        </div>
      </section>

      {/* SECTION D — PRODUCT JOURNEY */}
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
            tiêu chung: xây dựng trải nghiệm học tập thông minh, đáng tin cậy
            và lấy sinh viên làm trung tâm.
          </p>
        </div>

        <div className="team-members-grid" data-team-grid>
          {TEAM_MEMBERS.map((member) => (
            <TeamMemberCard key={member.id} member={member} />
          ))}
        </div>
      </section>

      {/* SECTION F — VALUES & CREDIBILITY */}
      <section
        className="team-section team-values"
        aria-labelledby="team-values-heading"
        data-reveal-section
      >
        <div className="team-section-header">
          <p className="team-section-eyebrow">VALUES &amp; ENGINEERING</p>
          <h2 id="team-values-heading" className="team-section-title">
            Những giá trị định hướng cách chúng tôi xây dựng sản phẩm.
          </h2>
        </div>

        <div className="team-values-grid">
          {TEAM_VALUES.map((val) => (
            <article key={val.key} className="team-value-card">
              <h3 className="team-value-title">{val.title}</h3>
              <p className="team-value-desc">{val.description}</p>
            </article>
          ))}
        </div>

        <div className="team-tech-block">
          <p className="team-tech-label">Nền tảng công nghệ sử dụng trong dự án</p>
          <ul className="team-tech-list" aria-label="Công nghệ của StudyFlow AI">
            {PROJECT_TECHNOLOGIES.map((tech) => (
              <li key={tech} className="team-tech-item">
                {tech}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* SECTION G — CLOSING BRAND SECTION */}
      <section
        className="team-closing"
        aria-labelledby="team-closing-heading"
        data-reveal-section
      >
        <div className="team-closing-ambient" aria-hidden="true" />
        <div className="team-closing-inner">
          <h2 id="team-closing-heading" className="team-closing-title">
            Học thông minh hơn.
            <br />
            Tiến xa hơn.
          </h2>
          <p className="team-closing-desc">
            StudyFlow AI — được xây dựng bởi sinh viên, dành cho sinh viên.
          </p>
          <p className="team-closing-tagline">Plan with AI. Stay in control.</p>
          <div className="team-closing-actions">
            <button
              type="button"
              className="team-btn team-btn-primary"
              onClick={onNavigateAssistant}
            >
              <span>Bắt đầu cùng StudyFlow AI</span>
              <ArrowRight size={16} aria-hidden="true" />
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
