import { useGSAP } from "@gsap/react"
import gsap from "gsap"
import { ScrollTrigger } from "gsap/ScrollTrigger"
import type { RefObject } from "react"

gsap.registerPlugin(ScrollTrigger)

export function useTeamAnimations(
  containerRef: RefObject<HTMLDivElement | null>,
) {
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
        // 1. HERO CHOREOGRAPHY
        const heroTl = gsap.timeline({
          defaults: { ease: "power3.out", duration: 0.7 },
        })

        heroTl
          .from("[data-ribbon-band]", {
            opacity: 0,
            scale: 0.96,
            transformOrigin: "center center",
            duration: 0.85,
            clearProps: "transform",
          })
          .from(
            "[data-ribbon-line]",
            {
              opacity: 0,
              y: 8,
              duration: 0.6,
              stagger: 0.08,
              clearProps: "transform",
            },
            "-=0.6",
          )
          .from(
            "[data-hero-eyebrow]",
            { opacity: 0, y: 10, duration: 0.45 },
            "-=0.55",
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
              y: 14,
              duration: 0.5,
              stagger: 0.08,
              clearProps: "transform",
            },
            "-=0.35",
          )

        // Finite subtle node drift, paused when tab hidden
        const nodeTween = gsap.to("[data-ribbon-node]", {
          y: -4,
          duration: 2.8,
          ease: "sine.inOut",
          stagger: { each: 0.26, yoyo: true, repeat: 3 },
          clearProps: "transform",
        })

        const handleVisibility = () => {
          if (document.visibilityState === "hidden") nodeTween.pause()
          else nodeTween.resume()
        }
        document.addEventListener("visibilitychange", handleVisibility)

        // 2. EDITORIAL SECTION REVEALS
        gsap.utils
          .toArray<HTMLElement>("[data-reveal-section]")
          .forEach((sec) => {
            gsap.from(sec, {
              opacity: 0,
              y: 20,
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

        // 3. PORTRAIT CHOREOGRAPHY
        const teamGrid = container.querySelector("[data-team-grid]")
        if (teamGrid) {
          gsap.from("[data-team-portrait]", {
            scale: 0.92,
            opacity: 0,
            duration: 0.5,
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

          gsap.from("[data-team-card]", {
            opacity: 0,
            y: 16,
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

        // 4. PRODUCT VISUALS
        const productGrid = container.querySelector(".team-product-grid")
        if (productGrid) {
          gsap.from(
            "[data-product-block], [data-product-assess], [data-product-learn]",
            {
              opacity: 0,
              y: 8,
              duration: 0.45,
              stagger: 0.05,
              ease: "power2.out",
              clearProps: "transform,opacity",
              scrollTrigger: {
                trigger: productGrid,
                scroller,
                start: "top 85%",
                once: true,
              },
            },
          )
        }

        // 5. INTEGRATED BRAND NUMBERS (06 / 03 / 01)
        gsap.utils.toArray<HTMLElement>("[data-count-target]").forEach((el) => {
          const target = Number(el.dataset.countTarget || 0)
          const counter = { val: 0 }
          gsap.to(counter, {
            val: target,
            duration: 0.8,
            ease: "power2.out",
            onUpdate: () => {
              el.textContent = String(Math.round(counter.val)).padStart(2, "0")
            },
          })
        })

        const handleResize = () => ScrollTrigger.refresh()
        window.addEventListener("resize", handleResize)

        return () => {
          document.removeEventListener("visibilitychange", handleVisibility)
          window.removeEventListener("resize", handleResize)
        }
      })

      return () => {
        mm.revert()
      }
    },
    { scope: containerRef },
  )
}
