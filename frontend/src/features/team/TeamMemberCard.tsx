import { useRef, useState } from "react"
import { ArrowUpRight, GitBranch } from "lucide-react"
import type { TeamMember } from "./teamData"

type TeamMemberCardProps = {
  member: TeamMember
  portraitAvailable?: boolean
}

export default function TeamMemberCard({
  member,
  portraitAvailable = false,
}: TeamMemberCardProps) {
  const cardRef = useRef<HTMLElement>(null)
  const [imgFailed, setImgFailed] = useState(false)
  const showPortrait = Boolean(
    portraitAvailable && member.portraitPath && !imgFailed,
  )

  const handlePointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return
    const el = cardRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const x = e.clientX - rect.left
    const y = e.clientY - rect.top
    el.style.setProperty("--spot-x", `${x}px`)
    el.style.setProperty("--spot-y", `${y}px`)
  }

  return (
    <article
      ref={cardRef}
      className={`team-member-card${member.isLeader ? " is-leader" : ""}`}
      data-team-card
      onPointerMove={handlePointerMove}
    >
      <div className="team-member-spotlight" aria-hidden="true" />
      <div className="team-member-header">
        <div className="team-avatar" aria-hidden={!showPortrait}>
          {showPortrait ? (
            <img
              src={member.portraitPath}
              alt={`Chân dung ${member.name}`}
              loading="lazy"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="team-avatar-initials">{member.initials}</span>
          )}
        </div>
        <div className="team-member-identity">
          <h3 className="team-member-name">{member.name}</h3>
          <p className="team-member-role">{member.role}</p>
        </div>
      </div>

      <p className="team-member-bio">{member.bio}</p>

      <ul className="team-member-skills" aria-label={`Kỹ năng của ${member.name}`}>
        {member.skills.map((skill) => (
          <li key={skill} className="team-skill-tag">
            {skill}
          </li>
        ))}
      </ul>

      <div className="team-member-footer">
        <a
          href={member.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="team-github-link"
          aria-label={`GitHub của ${member.name} (${member.githubHandle})`}
        >
          <GitBranch size={15} aria-hidden="true" />
          <span>@{member.githubHandle}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </article>
  )
}
