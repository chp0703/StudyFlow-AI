import { ArrowRight } from "lucide-react"
import { PRODUCT_PILLARS } from "./teamData"

type ProductJourneyProps = {
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

function ProductArtwork({
  target,
}: {
  target: "planner" | "assessment" | "learning"
}) {
  if (target === "planner") {
    return (
      <svg
        className="team-product-svg"
        viewBox="0 0 280 148"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="8"
          y="8"
          width="264"
          height="132"
          rx="12"
          className="team-art-surface"
        />
        <line x1="24" y1="36" x2="256" y2="36" className="team-art-line" />
        <line x1="88" y1="22" x2="88" y2="128" className="team-art-line" />
        <line x1="172" y1="22" x2="172" y2="128" className="team-art-line" />
        <rect
          data-product-block
          x="24"
          y="48"
          width="54"
          height="24"
          rx="6"
          className="team-art-block-primary"
        />
        <rect
          data-product-block
          x="98"
          y="64"
          width="64"
          height="32"
          rx="6"
          className="team-art-block-soft"
        />
        <rect
          data-product-block
          x="182"
          y="48"
          width="68"
          height="22"
          rx="6"
          className="team-art-block-accent"
        />
        <rect
          data-product-block
          x="182"
          y="82"
          width="52"
          height="28"
          rx="6"
          className="team-art-block-primary"
        />
      </svg>
    )
  }

  if (target === "assessment") {
    return (
      <svg
        className="team-product-svg"
        viewBox="0 0 280 148"
        fill="none"
        aria-hidden="true"
      >
        <rect
          x="8"
          y="8"
          width="264"
          height="132"
          rx="12"
          className="team-art-surface"
        />
        <circle cx="84" cy="74" r="38" className="team-art-ring-muted" />
        <circle
          data-product-assess
          cx="84"
          cy="74"
          r="38"
          strokeDasharray="176 240"
          strokeLinecap="round"
          transform="rotate(-90 84 74)"
          className="team-art-ring-active"
        />
        <circle cx="84" cy="74" r="14" className="team-art-block-soft" />
        <rect
          data-product-assess
          x="144"
          y="44"
          width="104"
          height="10"
          rx="5"
          className="team-art-block-primary"
        />
        <rect
          data-product-assess
          x="144"
          y="68"
          width="82"
          height="10"
          rx="5"
          className="team-art-block-accent"
        />
        <rect
          data-product-assess
          x="144"
          y="92"
          width="94"
          height="10"
          rx="5"
          className="team-art-block-soft"
        />
      </svg>
    )
  }

  return (
    <svg
      className="team-product-svg"
      viewBox="0 0 280 148"
      fill="none"
      aria-hidden="true"
    >
      <rect
        x="8"
        y="8"
        width="264"
        height="132"
        rx="12"
        className="team-art-surface"
      />
      <rect
        x="24"
        y="28"
        width="84"
        height="92"
        rx="8"
        className="team-art-block-soft"
      />
      <line x1="36" y1="48" x2="94" y2="48" className="team-art-line-strong" />
      <line x1="36" y1="64" x2="86" y2="64" className="team-art-line" />
      <line x1="36" y1="80" x2="90" y2="80" className="team-art-line" />
      <path
        data-product-learn
        d="M114 74 C 132 74, 134 52, 152 52"
        className="team-art-connector"
      />
      <rect
        data-product-learn
        x="156"
        y="34"
        width="98"
        height="36"
        rx="8"
        className="team-art-block-primary"
      />
      <rect
        data-product-learn
        x="156"
        y="82"
        width="84"
        height="32"
        rx="8"
        className="team-art-block-accent"
      />
    </svg>
  )
}

export default function ProductJourney({
  onNavigatePlanner,
  onNavigateStudy,
}: ProductJourneyProps) {
  const handleSelect = (target: "planner" | "assessment" | "learning") => {
    if (target === "planner") onNavigatePlanner()
    else onNavigateStudy(target)
  }

  return (
    <section
      className="team-section team-product"
      aria-labelledby="team-product-heading"
      data-reveal-section
    >
      <div className="team-section-header">
        <p className="team-section-eyebrow">PRODUCT EXPERIENCE</p>
        <h2 id="team-product-heading" className="team-section-title">
          Ba tính năng. Một hành trình học tập.
        </h2>
      </div>

      <div className="team-product-grid">
        {PRODUCT_PILLARS.map((pillar) => (
          <article key={pillar.step} className="team-product-module">
            <div className="team-product-visual">
              <ProductArtwork target={pillar.target} />
            </div>

            <div className="team-product-body">
              <p className="team-journey-step">{pillar.step}</p>
              <h3 className="team-journey-title">{pillar.title}</h3>
              <p className="team-journey-desc">{pillar.description}</p>
            </div>

            <button
              type="button"
              className="team-journey-cta"
              onClick={() => handleSelect(pillar.target)}
            >
              <span>{pillar.ctaLabel}</span>
              <ArrowRight
                size={15}
                className="team-link-arrow"
                aria-hidden="true"
              />
            </button>
          </article>
        ))}
      </div>
    </section>
  )
}
