import { useRef, useState } from "react"
import { ArrowUpRight, GitBranch } from "lucide-react"
import Modal from "../components/ui/Modal"
import ProductJourney from "../features/team/ProductJourney"
import TechMarquee from "../features/team/TechMarquee"
import TeamHero from "../features/team/TeamHero"
import TeamMemberCard from "../features/team/TeamMemberCard"
import {
  REPOSITORY_URL,
  TEAM_MEMBERS,
  type TeamMember,
} from "../features/team/teamData"
import { useTeamAnimations } from "../features/team/useTeamAnimations"

type TeamPageProps = {
  onNavigateAssistant: () => void
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

export default function Team({
  onNavigatePlanner,
  onNavigateStudy,
}: TeamPageProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const storyRef = useRef<HTMLElement>(null)
  const membersRef = useRef<HTMLElement>(null)
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null)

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
      {/* 01 — STUDIO HERO & 02 — BRAND NUMBERS */}
      <TeamHero
        onExploreTeam={() => scrollToSection(membersRef.current)}
        onExploreStory={() => scrollToSection(storyRef.current)}
      />

      {/* 03 — MEET THE TEAM */}
      <section
        ref={membersRef}
        id="team-members"
        className="team-editorial-band"
        aria-labelledby="team-members-heading"
        data-reveal-section
      >
        <div className="team-container">
          <div className="team-section-header">
            <h2 id="team-members-heading" className="team-section-title">
              Gặp gỡ đội ngũ StudyFlow AI.
            </h2>
            <p className="team-section-desc">
              Bấm vào từng thẻ thành viên để xem chi tiết vai trò, kỹ năng và
              đóng góp trong dự án.
            </p>
          </div>

          <div className="team-members-grid" data-team-grid>
            {TEAM_MEMBERS.map((member) => (
              <TeamMemberCard
                key={member.id}
                member={member}
                onInspect={() => setSelectedMember(member)}
              />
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

            <a
              href={REPOSITORY_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="team-github-link"
            >
              <GitBranch size={14} aria-hidden="true" />
              <span>Xem mã nguồn trên GitHub</span>
            </a>

            <svg
              className="team-story-ribbon"
              viewBox="0 0 420 56"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M4 44 C82 14, 152 48, 224 24 C296 0, 356 32, 416 12"
                stroke="currentColor"
                strokeWidth="1.5"
                strokeLinecap="round"
                opacity="0.35"
              />
            </svg>
          </div>
        </div>
      </section>

      {/* 05 — PRODUCT JOURNEY */}
      <ProductJourney
        onNavigatePlanner={onNavigatePlanner}
        onNavigateStudy={onNavigateStudy}
      />

      {/* 06 — TECH STACK MARQUEE */}
      <TechMarquee />

      {/* INTERACTIVE MEMBER DETAIL MODAL */}
      {selectedMember && (
        <Modal
          title={selectedMember.name}
          close={() => setSelectedMember(null)}
        >
          <div className="team-modal-body">
            <p className="team-modal-role">{selectedMember.role}</p>
            <p className="team-modal-bio">{selectedMember.bio}</p>
            <div className="team-modal-skills">
              {selectedMember.skills.map((skill) => (
                <span key={skill} className="team-modal-skill-chip">
                  {skill}
                </span>
              ))}
            </div>
            <div className="team-modal-footer">
              <a
                href={selectedMember.githubUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="team-github-link"
              >
                <GitBranch size={15} aria-hidden="true" />
                <span>GitHub @{selectedMember.githubHandle}</span>
                <ArrowUpRight size={15} aria-hidden="true" />
              </a>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
