import { useEffect, useState } from "react"
import { ArrowUpRight, GitBranch } from "lucide-react"
import PORTRAIT_MANIFEST from "virtual:team-portraits"
import Card from "../../components/ui/Card"
import type { TeamMember } from "./teamData"
import { resolveMemberPortrait } from "./teamPortraits"

type TeamMemberCardProps = {
  member: TeamMember
  objectPosition?: string
}

export default function TeamMemberCard({
  member,
  objectPosition = "center 20%",
}: TeamMemberCardProps) {
  const [imgFailed, setImgFailed] = useState(false)
  const resolvedUrl = resolveMemberPortrait(member.id, PORTRAIT_MANIFEST)
  const showPortrait = Boolean(resolvedUrl && !imgFailed)

  useEffect(() => {
    setImgFailed(false)
  }, [resolvedUrl])

  return (
    <Card className={`about-member-card${member.isLeader ? " is-leader" : ""}`}>
      <div className="about-member-header">
        <div className="about-portrait" aria-hidden={!showPortrait}>
          {showPortrait && resolvedUrl ? (
            <img
              src={resolvedUrl}
              alt={`Chân dung ${member.name}`}
              loading="lazy"
              style={{ objectPosition }}
              onError={() => setImgFailed(true)}
            />
          ) : (
            <span className="about-portrait-initials">{member.initials}</span>
          )}
        </div>
        <div className="about-member-identity">
          <h3 className="about-member-name">{member.name}</h3>
          <p className="about-member-role">{member.role}</p>
        </div>
      </div>

      <p className="about-member-bio">{member.bio}</p>

      <div className="about-member-footer">
        <ul className="about-member-skills" aria-label={`Kỹ năng của ${member.name}`}>
          {member.skills.slice(0, 4).map((skill) => (
            <li key={skill} className="about-skill-chip">
              {skill}
            </li>
          ))}
        </ul>
        <a
          href={member.githubUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="about-github-link"
          aria-label={`GitHub của ${member.name} (${member.githubHandle})`}
        >
          <GitBranch size={14} aria-hidden="true" />
          <span>@{member.githubHandle}</span>
          <ArrowUpRight size={14} aria-hidden="true" />
        </a>
      </div>
    </Card>
  )
}
