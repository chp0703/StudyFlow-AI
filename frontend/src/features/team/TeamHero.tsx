import { ArrowDown, ArrowRight } from "lucide-react"

type TeamHeroProps = {
  onExploreTeam: () => void
  onExploreStory: () => void
}

const FLOW_NODES = [
  { id: "n1", cx: 118, cy: 112, r: 6.5 },
  { id: "n2", cx: 256, cy: 64, r: 5.5 },
  { id: "n3", cx: 382, cy: 146, r: 7.5 },
  { id: "n4", cx: 184, cy: 238, r: 6 },
  { id: "n5", cx: 326, cy: 268, r: 6.5 },
  { id: "n6", cx: 454, cy: 96, r: 6 },
]

export default function TeamHero({
  onExploreTeam,
  onExploreStory,
}: TeamHeroProps) {
  return (
    <section className="team-hero" aria-labelledby="team-hero-heading">
      <div className="team-hero-ambient" aria-hidden="true" />
      <div className="team-hero-grid-overlay" aria-hidden="true" />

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
            Chúng tôi kiến tạo một trải nghiệm học tập thông minh, nơi công nghệ
            giúp mỗi sinh viên hiểu rõ năng lực, chủ động lập kế hoạch và làm
            chủ hành trình tri thức của mình.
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
              <span>Tìm hiểu StudyFlow AI</span>
              <ArrowRight
                size={16}
                className="team-btn-icon"
                aria-hidden="true"
              />
            </button>
          </div>
          <p className="team-hero-tagline" data-hero-stagger>
            Plan with AI. Stay in control.
          </p>
        </div>

        <div className="team-hero-visual" aria-hidden="true" data-hero-visual>
          <svg
            className="team-flow-svg"
            viewBox="0 0 540 340"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient
                id="teamFlowGradA"
                x1="70"
                y1="70"
                x2="470"
                y2="270"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#c4b5fd" stopOpacity="0.9" />
                <stop offset="50%" stopColor="#8b5cf6" stopOpacity="0.7" />
                <stop offset="100%" stopColor="#38bdf8" stopOpacity="0.75" />
              </linearGradient>
              <linearGradient
                id="teamFlowGradB"
                x1="118"
                y1="238"
                x2="454"
                y2="96"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#a78bfa" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#818cf8" stopOpacity="0.85" />
              </linearGradient>
              <radialGradient id="teamNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#ede9fe" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#8b5cf6" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Orbital trajectory */}
            <ellipse
              cx="285"
              cy="170"
              rx="210"
              ry="118"
              transform="rotate(-11 285 170)"
              stroke="rgba(196, 181, 253, 0.16)"
              strokeWidth="1"
              strokeDasharray="4 8"
            />

            {/* Primary knowledge flow curves */}
            <path
              className="team-flow-path"
              data-flow-path
              d="M118 112 C 178 60, 212 56, 256 64 C 314 76, 338 128, 382 146 C 418 160, 434 122, 454 96"
              stroke="url(#teamFlowGradA)"
              strokeWidth="2"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M118 112 C 132 174, 154 218, 184 238 C 232 268, 276 278, 326 268 C 372 258, 376 196, 382 146"
              stroke="url(#teamFlowGradB)"
              strokeWidth="1.6"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M256 64 C 236 136, 212 188, 184 238"
              stroke="url(#teamFlowGradB)"
              strokeWidth="1.25"
              strokeDasharray="4 6"
              strokeLinecap="round"
            />
            <path
              className="team-flow-path"
              data-flow-path
              d="M326 268 C 382 238, 426 172, 454 96"
              stroke="url(#teamFlowGradA)"
              strokeWidth="1.25"
              strokeDasharray="3 6"
              strokeLinecap="round"
            />

            {/* Traveling light pulse */}
            <circle
              className="team-flow-pulse"
              data-flow-pulse
              cx="118"
              cy="112"
              r="3.5"
              fill="#f5f3ff"
            />

            {FLOW_NODES.map((node) => (
              <g key={node.id} className="team-flow-node" data-flow-node>
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r * 3.6}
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
