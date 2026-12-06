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
      {/* 01 — CINEMATIC HERO & 02 — INTEGRATED BRAND NUMBERS */}
      <TeamHero
        onExploreTeam={() => scrollToSection(membersRef.current)}
        onExploreStory={() => scrollToSection(storyRef.current)}
      />

      {/* 03 — MEET THE TEAM (WARM EDITORIAL PAPER SURFACE) */}
      <section
        ref={membersRef}
        id="team-members"
        className="team-editorial-band"
        aria-labelledby="team-members-heading"
        data-reveal-section
      >
        <div className="team-container">
          <div className="team-section-header">
            <p className="team-section-eyebrow">THE PEOPLE</p>
            <h2 id="team-members-heading" className="team-section-title">
              Những người đứng sau
              <br />
              một cách học mới.
            </h2>
            <p className="team-section-desc">
              Sáu cá tính, sáu thế mạnh, cùng một niềm tin vào sức mạnh của công
              nghệ và tri thức.
            </p>
          </div>

          <div className="team-members-grid" data-team-grid>
            {TEAM_MEMBERS.map((member) => (
              <TeamMemberCard key={member.id} member={member} />
            ))}
          </div>
        </div>
      </section>

      {/* 04 — OUR STORY / MANIFESTO */}
      <section
        ref={storyRef}
        id="team-story"
        className="team-section team-container team-story"
        aria-labelledby="team-story-heading"
        data-reveal-section
      >
        <div className="team-story-layout">
          <div className="team-story-lead">
            <p className="team-section-eyebrow">MANIFESTO</p>
            <h2 id="team-story-heading" className="team-manifesto-headline">
              Công nghệ tốt không thay thế tư duy của con người.
            </h2>
            <p className="team-manifesto-sub">
              Công nghệ tốt giúp con người đưa ra những quyết định tốt hơn.
            </p>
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
              viewBox="0 0 420 56"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M8 40 C 96 40, 124 14, 212 14 C 300 14, 326 38, 412 18"
                stroke="var(--team-purple)"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
              <path
                d="M8 48 C 96 48, 124 22, 212 22 C 300 22, 326 46, 412 26"
                stroke="var(--team-violet)"
                strokeWidth="1"
                strokeOpacity="0.45"
                strokeLinecap="round"
              />
              <circle cx="8" cy="40" r="3.5" fill="var(--team-purple)" />
              <circle cx="212" cy="14" r="4.5" fill="var(--team-violet)" />
              <circle cx="412" cy="18" r="3.5" fill="var(--team-purple)" />
            </svg>
          </div>
        </div>
      </section>

      {/* 05 — PRODUCT EXPERIENCE */}
      <div className="team-container">
        <ProductJourney
          onNavigatePlanner={onNavigatePlanner}
          onNavigateStudy={onNavigateStudy}
        />
      </div>

      {/* 06 — VALUES AND ENGINEERING */}
      <section
        className="team-section team-container team-values"
        aria-labelledby="team-values-heading"
        data-reveal-section
      >
        <div className="team-values-layout">
          <div className="team-values-lead">
            <p className="team-section-eyebrow">VALUES &amp; ENGINEERING</p>
            <h2 id="team-values-heading" className="team-section-title">
              Cách chúng tôi xây dựng StudyFlow AI.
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

      {/* 07 — TECHNOLOGY SIGNATURE */}
      <section
        className="team-section team-container team-tech"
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

      {/* 08 — CLOSING BRAND EXPERIENCE */}
      <section
        className="team-closing"
        aria-labelledby="team-closing-heading"
        data-reveal-section
      >
        <div className="team-closing-ambient" aria-hidden="true" />
        <svg
          className="team-closing-ribbon"
          viewBox="0 0 800 120"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M0 88 C 180 88, 240 24, 400 28 C 560 32, 620 92, 800 36"
            stroke="rgba(196, 181, 253, 0.28)"
            strokeWidth="1.5"
          />
          <path
            d="M0 98 C 180 98, 240 34, 400 38 C 560 42, 620 102, 800 46"
            stroke="rgba(139, 112, 190, 0.22)"
            strokeWidth="1"
          />
        </svg>

        <div className="team-closing-inner">
          <p className="team-closing-eyebrow">HUMAN BY DESIGN</p>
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
