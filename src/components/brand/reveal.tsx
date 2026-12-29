"use client";

import { useEffect, useRef } from "react";

/**
 * Small GSAP choreography for the brand page. Everything is skipped when the
 * visitor prefers reduced motion, and nothing here is needed for the page to
 * read correctly - the copy is in the HTML before the animation runs.
 */
export function BrandMotion({ children }: { children: React.ReactNode }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (media.matches) return;

    let cleanup: (() => void) | undefined;
    let cancelled = false;

    (async () => {
      const [{ gsap }, { ScrollTrigger }] = await Promise.all([import("gsap"), import("gsap/ScrollTrigger")]);
      if (cancelled) return;
      gsap.registerPlugin(ScrollTrigger);
      const scope = root.current;
      if (!scope) return;

      const context = gsap.context(() => {
        gsap.from("[data-reveal]", {
          y: 28,
          opacity: 0,
          duration: 1,
          ease: "power3.out",
          stagger: 0.12,
          scrollTrigger: { trigger: "[data-hero]", start: "top 80%" },
        });

        gsap.to("[data-hero-glow]", {
          scale: 1.15,
          opacity: 0.85,
          ease: "none",
          scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
        });

        const steps = gsap.utils.toArray<HTMLElement>("[data-ritual-step]");
        const pin = document.querySelector("[data-ritual]");
        if (pin && steps.length) {
          const timeline = gsap.timeline({
            scrollTrigger: {
              trigger: pin,
              start: "top top",
              end: `+=${steps.length * 70}%`,
              scrub: 0.6,
              pin: true,
            },
          });
          timeline.to("[data-ritual-progress]", { scaleX: 1, ease: "none", duration: steps.length });
          steps.forEach((step, index) => {
            timeline.fromTo(step, { opacity: 0.15, y: 40 }, { opacity: 1, y: 0, duration: 0.8 }, index);
          });
        }

        gsap.utils.toArray<HTMLElement>("[data-card]").forEach((card) => {
          gsap.from(card, {
            y: 40,
            opacity: 0,
            duration: 0.9,
            ease: "power2.out",
            scrollTrigger: { trigger: card, start: "top 88%" },
          });
        });
      }, scope);

      cleanup = () => context.revert();
    })();

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return <div ref={root}>{children}</div>;
}
