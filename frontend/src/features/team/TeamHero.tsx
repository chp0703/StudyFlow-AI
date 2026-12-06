import { ArrowDown, ArrowRight } from "lucide-react"

type TeamHeroProps = {
  onExploreTeam: () => void
  onExploreStory: () => void
}

const FLOW_NODES = [
  { id: "n1", cx: 110, cy: 95, r: 6 },
  { id: "n2", cx: 235, cy: 62, r: 5 },
  { id: "n3", cx: 345, cy: 132, r: 7 },
  { id: "n4", cx: 175, cy: 205, r: 5.5 },
  { id: "n5", cx: 295, cy: 238, r: 6 },
  { id: "n6", cx: 410, cy: 84, r: 5.5 },
]

export default function TeamHero({
  onExploreTeam,
  onExploreStory,
}: TeamHeroProps) {
  return (
    <section className="team-hero" aria-labelledby="team-hero-heading">
      <div className="team-hero-ambient" aria-hidden="true" />
      <div className="team-hero-inner">
        <div className="team-hero-copy">
          <p className="team-hero-eyebrow" data-hero-eyebrow>
            THE PEOPLE BEHIND STUDYFLOW AI
          </p>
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
              <span className="team-hero-line" data-hero-line>
                Một tầm nhìn.
              </span>
            </span>
          </h1>
          <p className="team-hero-description" data-hero-stagger>
            Chúng tôi không chỉ xây dựng một ứng dụng học tập. Chúng tôi đang
            kiến tạo một trải nghiệm giúp mỗi sinh viên học tập có định hướng,
            hiểu rõ năng lực của mình và chủ động làm chủ hành trình tri thức.
          </p>
          <div className="team-hero-actions" data-hero-stagger>
            <button
              type="button"
              className="team-btn team-btn-primary"
              onClick={onExploreTeam}
            >
              <span>Khám phá đội ngũ</span>
              <ArrowDown size={16} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="team-btn team-btn-secondary"
              onClick={onExploreStory}
            >
              <span>Tìm hiểu StudyFlow AI</span>
              <ArrowRight size={16} aria-hidden="true" />
            </button>
          </div>
          <p className="team-hero-tagline" data-hero-stagger>
            Plan with AI. Stay in control.
          </p>
        </div>

        <div className="team-hero-visual" aria-hidden="true" data-hero-visual>
          <svg
            className="team-flow-svg"
            viewBox="0 0 480 300"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient
                id="teamFlowGradA"
                x1="60"
                y1="60"
                x2="420"
                y2="240"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.85" />
                <stop offset="50%" stopColor="#8b5cf6" stopOpacity="0.6" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.7" />
              </linearGradient>
              <linearGradient
                id="teamFlowGradB"
                x1="110"
                y1="210"
                x2="410"
                y2="84"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0.8" />
              </linearGradient>
              <radialGradient id="teamNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ddd6fe" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#8b5cf6" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </radialGradient>
            </defs>

            <path
              className="team-flow-path"
              data-flow-path
              d="M110 95 C 165 55, 195 55, 235 62 C 285 72, 305 118, 345 132 C 378 144, 392 108, 410 84"
              stroke="url(#teamFlowGradA)"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M110 95 C 122 150, 145 186, 175 205 C 218 232, 255 245, 295 238 C 335 230, 340 176, 345 132"
              stroke="url(#teamFlowGradB)"
              strokeWidth="1.5"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M235 62 C 218 122, 198 164, 175 205"
              stroke="url(#teamFlowGradB)"
              strokeWidth="1.25"
              strokeDasharray="4 6"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M295 238 C 345 212, 385 152, 410 84"
              stroke="url(#teamFlowGradA)"
              strokeWidth="1.25"
              strokeDasharray="3 6"
              strokeLinecap="round"
            />

            {FLOW_NODES.map((node) => (
              <g key={node.id} className="team-flow-node" data-flow-node>
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r * 3.4}
                  fill="url(#teamNodeGlow)"
                />
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r}
                  fill="#ede9fe"
                  stroke="#8b5cf6"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
        </div>
      </div>
    </section>
  )
}
