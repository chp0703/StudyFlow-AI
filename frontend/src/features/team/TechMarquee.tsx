import { useEffect, useRef } from "react"
import { PROJECT_TECHNOLOGY_ITEMS } from "./teamData"

const BASE_URL = import.meta.env.BASE_URL.endsWith("/")
  ? import.meta.env.BASE_URL
  : `${import.meta.env.BASE_URL}/`

function TechChip({ name, logoFile }: { name: string; logoFile: string }) {
  return (
    <span className="team-tech-chip">
      <img
        src={`${BASE_URL}tech/${logoFile}`}
        alt=""
        className="team-tech-logo"
        loading="lazy"
      />
      <span>{name}</span>
    </span>
  )
}

export default function TechMarquee() {
  const groupRef = useRef<HTMLUListElement>(null)
  const trackRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const group = groupRef.current
    const track = trackRef.current
    if (!group || !track) return

    const updateMetrics = () => {
      const distance = group.offsetWidth + 14
      if (distance <= 14) return
      track.style.setProperty("--marquee-distance", `${distance}px`)
      track.style.setProperty(
        "--marquee-duration",
        `${Math.max(12, distance / 40).toFixed(2)}s`,
      )
    }

    updateMetrics()
    const observer = new ResizeObserver(updateMetrics)
    observer.observe(group)
    return () => observer.disconnect()
  }, [])

  return (
    <div className="team-marquee-wrap">
      <p className="team-tech-label">Nền tảng công nghệ sử dụng trong dự án</p>

      <div className="team-marquee-viewport">
        <div ref={trackRef} className="team-marquee-track is-left">
          <ul ref={groupRef} className="team-marquee-group">
            {PROJECT_TECHNOLOGY_ITEMS.map((tech) => (
              <li key={tech.name}>
                <TechChip name={tech.name} logoFile={tech.logoFile} />
              </li>
            ))}
          </ul>
          <ul className="team-marquee-group" aria-hidden="true">
            {PROJECT_TECHNOLOGY_ITEMS.map((tech) => (
              <li key={`${tech.name}-dup`}>
                <TechChip name={tech.name} logoFile={tech.logoFile} />
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  )
}
