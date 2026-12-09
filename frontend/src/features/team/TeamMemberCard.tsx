import { useEffect, useRef, useState } from "react"
import { ArrowUpRight, GitBranch } from "lucide-react"
import PORTRAIT_MANIFEST from "virtual:team-portraits"
import type { TeamMember } from "./teamData"
import { resolveMemberPortrait } from "./teamPortraits"

type TeamMemberCardProps = {
  member: TeamMember
  objectPosition?: string
  onInspect?: () => void
}

export default function TeamMemberCard({
  member,
  objectPosition = "center 20%",
  onInspect,
}: TeamMemberCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const [imgFailed, setImgFailed] = useState(false)
  const resolvedUrl = resolveMemberPortrait(member.id, PORTRAIT_MANIFEST)
  const showPortrait = Boolean(resolvedUrl && !imgFailed)

  useEffect(() => {
    setImgFailed(false)
  }, [resolvedUrl])

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty("--spot-x", `${e.clientX - rect.left}px`)
    el.style.setProperty("--spot-y", `${e.clientY - rect.top}px`)
  }

  return (
    <article
      ref={cardRef}
      className={`team-profile${member.isLeader ? " is-leader" : ""}`}
      data-team-card
      onPointerMove={handlePointerMove}
    >
      <div className="team-profile-spotlight" aria-hidden="true" />
      <div className="team-profile-accent" aria-hidden="true" />

      <div className="team-profile-top">
        <div
          className="team-portrait"
          data-team-portrait
          aria-hidden={!showPortrait}
        >
          {showPortrait && resolvedUrl ? (
            <img
              src={resolvedUrl}
              alt={`Chân dung ${member.name}`}
              loading="lazy"
              style={{ objectPosition }}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="team-portrait-initials">{member.initials}</span>
          )}
        </div>

        <div className="team-profile-identity" data-team-identity>
          <h3 className="team-profile-name">{member.name}</h3>
          <p className="team-profile-role">{member.role}</p>
        </div>
      </div>

      <p className="team-profile-bio">{member.bio}</p>

      <div className="team-profile-meta">
        <p
          className="team-profile-skills"
          aria-label={`Kỹ năng của ${member.name}`}
        >
          {member.skills.join(" · ")}
        </p>
        <div className="team-profile-links">
          {onInspect && (
            <button
              type="button"
              className="team-inspect-btn"
              onClick={onInspect}
            >
              Xem chi tiết
            </button>
          )}
          <a
            href={member.githubUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="team-github-link"
            aria-label={`GitHub của ${member.name} (${member.githubHandle})`}
          >
            <GitBranch size={14} aria-hidden="true" />
            <span>@{member.githubHandle}</span>
            <ArrowUpRight
              size={14}
              className="team-link-arrow"
              aria-hidden="true"
            />
          </a>
        </div>
      </div>
    </article>
  )
}
