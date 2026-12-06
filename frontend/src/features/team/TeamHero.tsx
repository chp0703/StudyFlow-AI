import { ArrowDown, ArrowRight } from "lucide-react"
import { BRAND_NUMBERS } from "./teamData"

type TeamHeroProps = {
  onExploreTeam: () => void
  onExploreStory: () => void
}

const RIBBON_NODES = [
  { id: "n1", cx: 88, cy: 238, r: 5.5 },
  { id: "n2", cx: 176, cy: 152, r: 6 },
  { id: "n3", cx: 268, cy: 186, r: 5.5 },
  { id: "n4", cx: 356, cy: 102, r: 6.5 },
  { id: "n5", cx: 432, cy: 158, r: 5.5 },
  { id: "n6", cx: 496, cy: 76, r: 6 },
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
            HUMAN BY DESIGN — STUDYFLOW AI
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
            Được xây dựng bởi những sinh viên tin rằng công nghệ có thể giúp
            việc học trở nên chủ động, thông minh và mang dấu ấn của mỗi người.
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
            className="team-ribbon-svg"
            viewBox="0 0 560 320"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
          >
            <defs>
              <linearGradient
                id="ribbonFillA"
                x1="40"
                y1="260"
                x2="520"
                y2="60"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#8B70BE" stopOpacity="0.14" />
                <stop offset="50%" stopColor="#A78BFA" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#EEEAF7" stopOpacity="0.18" />
              </linearGradient>
              <linearGradient
                id="ribbonStroke"
                x1="50"
                y1="250"
                x2="510"
                y2="70"
                gradientUnits="userSpaceOnUse"
              >
                <stop offset="0%" stopColor="#A78BFA" stopOpacity="0.55" />
                <stop offset="55%" stopColor="#DDD6FE" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#C4B5FD" stopOpacity="0.65" />
              </linearGradient>
              <radialGradient id="ribbonNodeGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#F5F3FF" stopOpacity="0.95" />
                <stop offset="45%" stopColor="#8B70BE" stopOpacity="0.45" />
                <stop offset="100%" stopColor="#8B70BE" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Sculptural translucent ribbon band */}
            <path
              data-ribbon-band
              d="M44 252 C 118 256, 134 140, 212 146 C 288 152, 304 204, 366 120 C 414 54, 466 138, 520 66 L 520 112 C 464 182, 418 102, 368 164 C 306 242, 286 196, 212 190 C 136 184, 120 292, 44 288 Z"
              fill="url(#ribbonFillA)"
            />

            {/* Fine parallel ribbon lines */}
            <path
              data-ribbon-line
              d="M44 252 C 118 256, 134 140, 212 146 C 288 152, 304 204, 366 120 C 414 54, 466 138, 520 66"
              stroke="url(#ribbonStroke)"
              strokeWidth="1.75"
              strokeLinecap="round"
            />
            <path
              data-ribbon-line
              d="M44 264 C 119 268, 135 154, 212 160 C 287 166, 304 216, 367 134 C 415 68, 466 150, 520 80"
              stroke="url(#ribbonStroke)"
              strokeWidth="1"
              strokeOpacity="0.55"
              strokeLinecap="round"
            />
            <path
              data-ribbon-line
              d="M44 276 C 120 280, 136 170, 212 176 C 286 182, 305 228, 368 148 C 416 84, 466 164, 520 96"
              stroke="url(#ribbonStroke)"
              strokeWidth="0.9"
              strokeOpacity="0.35"
              strokeLinecap="round"
            />

            {/* Six meaningful connection nodes */}
            {RIBBON_NODES.map((node) => (
              <g key={node.id} className="team-ribbon-node" data-ribbon-node>
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r * 3.8}
                  fill="url(#ribbonNodeGlow)"
                />
                <circle
                  cx={node.cx}
                  cy={node.cy}
                  r={node.r}
                  fill="#F5F3FF"
                  stroke="#8B70BE"
                  strokeWidth="1.5"
                />
              </g>
            ))}
          </svg>
        </div>
      </div>

      {/* 02 — INTEGRATED BRAND NUMBERS */}
      <div
        className="team-hero-metrics"
        aria-label="Những con số cốt lõi"
        data-hero-stagger
      >
        {BRAND_NUMBERS.map((item) => (
          <div key={item.label} className="team-hero-metric">
            <span
              className="team-hero-metric-val"
              data-count-target={item.numericValue}
            >
              {item.value}
            </span>
            <span className="team-hero-metric-label">{item.label}</span>
          </div>
        ))}
      </div>
    </section>
  )
}
