import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import type { RefObject } from "react"

gsap.registerPlugin(ScrollTrigger)

export function useTeamAnimations(containerRef: RefObject<HTMLDivElement | null>) {
  useGSAP(
    () => {
      const container = containerRef.current
      if (!container) return

      const mm = gsap.matchMedia()
      const scrollEl = document.getElementById("main-content")
      const scroller =
        scrollEl && scrollEl.scrollHeight > scrollEl.clientHeight
          ? scrollEl
          : window

      mm.add("(prefers-reduced-motion: no-preference)", () => {
        // MOTION A — HERO INTRO
        const heroTl = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.7 },
        })

        heroTl
          .from("[data-hero-visual]", {
            opacity: 0,
            scale: 0.96,
            duration: 0.85,
            clearProps: "transform",
          })
          .from(
            "[data-hero-eyebrow]",
            { opacity: 0, y: 12, duration: 0.45 },
            "-=0.6",
          )
          .from(
            "[data-hero-line]",
            {
              yPercent: 105,
              opacity: 0,
              duration: 0.65,
              stagger: 0.1,
              clearProps: "transform",
            },
            "-=0.35",
          )
          .from(
            "[data-hero-stagger]",
            {
              opacity: 0,
              y: 16,
              duration: 0.5,
              stagger: 0.08,
              clearProps: "transform",
            },
            "-=0.35",
          )

        // MOTION B — FLOW OF KNOWLEDGE (finite subtle node pulse, paused when tab hidden)
        const nodeTween = gsap.to("[data-flow-node]", {
          y: -4,
          duration: 2.8,
          ease: "sine.inOut",
          stagger: { each: 0.28, yoyo: true, repeat: 3 },
          clearProps: "transform",
        })

        const handleVisibility = () => {
          if (document.visibilityState === "hidden") nodeTween.pause()
          else nodeTween.resume()
        }
        document.addEventListener("visibilitychange", handleVisibility)

        // MOTION C — SCROLL REVEAL
        gsap.utils.toArray<HTMLElement>("[data-reveal-section]").forEach((sec) => {
          gsap.from(sec, {
            opacity: 0,
            y: 22,
            duration: 0.6,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: sec,
              scroller,
              start: "top 86%",
              once: true,
            },
          })
        })

        // MOTION D — TEAM CARD STAGGER
        const teamGrid = container.querySelector("[data-team-grid]")
        if (teamGrid) {
          gsap.from("[data-team-card]", {
            opacity: 0,
            y: 20,
            duration: 0.55,
            stagger: 0.07,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: teamGrid,
              scroller,
              start: "top 85%",
              once: true,
            },
          })
        }

        // MOTION F — PRODUCT CONNECTIONS
        const journeyLine = container.querySelector("[data-journey-line]")
        if (journeyLine) {
          gsap.from(journeyLine, {
            opacity: 0,
            scaleX: 0.2,
            transformOrigin: "left center",
            duration: 0.7,
            ease: "power2.out",
            clearProps: "transform,opacity",
            scrollTrigger: {
              trigger: journeyLine,
              scroller,
              start: "top 88%",
              once: true,
            },
          })
        }

        // MOTION H — NUMBER REVEAL (06 / 03 / 01)
        gsap.utils.toArray<HTMLElement>("[data-count-target]").forEach((el) => {
          const target = Number(el.dataset.countTarget || 0)
          const counter = { val: 0 }
          gsap.to(counter, {
            val: target,
            duration: 0.85,
            ease: "power2.out",
            scrollTrigger: {
              trigger: el,
              scroller,
              start: "top 88%",
              once: true,
            },
            onUpdate: () => {
              el.textContent = String(Math.round(counter.val)).padStart(2, "0")
            },
          })
        })

        return () => {
          document.removeEventListener("visibilitychange", handleVisibility)
        }
      })

      return () => {
        mm.revert()
      }
    },
    { scope: containerRef },
  )
}
