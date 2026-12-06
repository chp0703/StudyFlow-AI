import { ArrowRight, BookOpen, BrainCircuit, CalendarDays } from "lucide-react"
import { PRODUCT_PILLARS } from "./teamData"

type ProductJourneyProps = {
  onNavigatePlanner: () => void
  onNavigateStudy: (area: "assessment" | "learning") => void
}

function PillarIcon({
  target,
}: {
  target: "planner" | "assessment" | "learning"
}) {
  if (target === "planner") return <CalendarDays size={20} aria-hidden="true" />
  if (target === "assessment")
    return <BrainCircuit size={20} aria-hidden="true" />
  return <BookOpen size={20} aria-hidden="true" />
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
        <p className="team-section-eyebrow">CONNECTED LEARNING JOURNEY</p>
        <h2 id="team-journey-heading" className="team-section-title">
          Ba tính năng. Một hành trình học tập.
        </h2>
      </div>

      <div className="team-journey-flow">
        {PRODUCT_PILLARS.map((pillar, index) => (
          <article
            key={pillar.step}
            className={`team-journey-row team-journey-${pillar.target}`}
          >
            <div className="team-journey-index" aria-hidden="true">
              <span className="team-journey-num">0{index + 1}</span>
              <span className="team-journey-glyph">
                <PillarIcon target={pillar.target} />
              </span>
            </div>

            <div className="team-journey-content">
              <p className="team-journey-step">{pillar.step}</p>
              <h3 className="team-journey-title">{pillar.title}</h3>
              <p className="team-journey-desc">{pillar.description}</p>
            </div>

            <div className="team-journey-action">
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
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}
