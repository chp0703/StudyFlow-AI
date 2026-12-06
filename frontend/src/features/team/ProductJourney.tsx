import { ArrowRight } from "lucide-react"
import { PRODUCT_PILLARS } from "./teamData"

type ProductJourneyProps = {
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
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
      className="team-section team-journey"
      aria-labelledby="team-journey-heading"
      data-reveal-section
    >
      <div className="team-section-header">
        <p className="team-section-eyebrow">PRODUCT JOURNEY</p>
        <h2 id="team-journey-heading" className="team-section-title">
          Ba tính năng. Một hành trình học tập.
        </h2>
      </div>

      <div className="team-journey-wrap">
        <svg
          className="team-journey-connector"
          viewBox="0 0 900 24"
          fill="none"
          aria-hidden="true"
        >
          <path
            data-journey-line
            d="M 150 12 L 450 12 L 750 12"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeDasharray="6 6"
          />
          <circle data-journey-dot cx="150" cy="12" r="4" fill="currentColor" />
          <circle data-journey-dot cx="450" cy="12" r="4" fill="currentColor" />
          <circle data-journey-dot cx="750" cy="12" r="4" fill="currentColor" />
        </svg>

        <div className="team-journey-grid">
          {PRODUCT_PILLARS.map((pillar) => (
            <article key={pillar.step} className="team-journey-card">
              <p className="team-journey-step">{pillar.step}</p>
              <h3 className="team-journey-title">{pillar.title}</h3>
              <p className="team-journey-desc">{pillar.description}</p>
              <button
                type="button"
                className="team-journey-cta"
                onClick={() => handleSelect(pillar.target)}
              >
                <span>{pillar.ctaLabel}</span>
                <ArrowRight size={15} aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
