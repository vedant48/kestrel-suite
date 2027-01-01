"use client";

import { useEffect } from "react";

/**
 * Every piece of timing on the brand page lives here.
 *
 * One timeline per section, and anything tied to the scroll position is
 * scrubbed rather than fired on entry. Only transforms and opacity move, so
 * the browser never has to lay the page out again mid-scroll.
 *
 * If the visitor asks for reduced motion this file does nothing at all and
 * the stylesheet leaves the page in its finished state. The intro curtain is
 * pure CSS for the same reason: it has to leave on its own even if the
 * JavaScript never arrives.
 */
export function BrandExperience() {
  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (reduce.matches) return;

    let cancelled = false;
    let stop: (() => void) | undefined;

    (async () => {
      try {
      const [{ gsap }, { ScrollTrigger }, { default: Lenis }] = await Promise.all([
        import("gsap"),
        import("gsap/ScrollTrigger"),
        import("lenis"),
      ]);
      if (cancelled) return;

      gsap.registerPlugin(ScrollTrigger);

      // Lenis moves the page, GSAP keeps the triggers in step with it.
      const lenis = new Lenis({ lerp: 0.09, wheelMultiplier: 1, touchMultiplier: 1.4 });
      lenis.on("scroll", ScrollTrigger.update);
      const raf = (time: number) => lenis.raf(time * 1000);
      gsap.ticker.add(raf);
      gsap.ticker.lagSmoothing(0);

      const ctx = gsap.context(() => {
        /* ---------------------------------------------------------------
           Hero. The three lines start pushed down behind their own mask in
           CSS, so the reveal is a transform and nothing else.
        --------------------------------------------------------------- */
        const intro = gsap.timeline({ delay: 0.5, defaults: { ease: "expo.out", duration: 1.2 } });
        intro
          .to("[data-line]", { y: 0, stagger: 0.085 })
          .to("[data-hero-sub]", { opacity: 1, y: 0, duration: 0.9 }, "-=0.75")
          .to("[data-hero-cta]", { opacity: 1, y: 0, duration: 0.9 }, "-=0.8")
          .to("[data-hero-meta]", { opacity: 1, duration: 0.8 }, "-=0.7");

        // One restrained move on the plate behind the type.
        gsap.to("[data-hero-plate]", {
          yPercent: -9,
          ease: "none",
          scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
        });

        // The photograph moves less than the page does, so it reads as depth
        // rather than as a zoom. Scaling from 1.08 keeps the frame full.
        const heroPhoto = document.querySelector<HTMLElement>("[data-hero-media] img");
        if (heroPhoto) {
          gsap.fromTo(
            heroPhoto,
            { scale: 1.08 },
            {
              scale: 1,
              ease: "none",
              scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
            },
          );
        }

        gsap.to("[data-hero-title]", {
          yPercent: 12,
          opacity: 0.35,
          ease: "none",
          scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
        });

        /* ---------------------------------------------------------------
           The pour: pinned, three scenes crossing over each other while the
           section holds still.
        --------------------------------------------------------------- */
        const mm = gsap.matchMedia();

        mm.add("(min-width: 768px)", () => {
          const scenes = gsap.utils.toArray<HTMLElement>("[data-scene]");
          gsap.set(scenes.slice(1), { opacity: 0, yPercent: 6 });

          const story = gsap.timeline({
            scrollTrigger: {
              trigger: "[data-story]",
              start: "top top",
              end: () => `+=${(scenes.length - 1) * window.innerHeight}`,
              pin: true,
              scrub: 0.6,
              anticipatePin: 1,
              invalidateOnRefresh: true,
            },
          });

          scenes.forEach((scene, index) => {
            if (index === 0) return;
            // The two scenes overlap and move in opposite directions, so the
            // section never goes blank between beats and the change reads as a
            // slide rather than a dissolve.
            // Fully overlapped cross-fade: what leaves and what arrives add up
            // to one visible scene at every point of the scroll, so the pinned
            // section never goes dim between beats.
            story
              .to(scenes[index - 1], { opacity: 0, yPercent: -6, duration: 1 }, index - 1)
              .to(scene, { opacity: 1, yPercent: 0, duration: 1 }, index - 1);
          });

          story.to("[data-story-rail]", { scaleX: 1, duration: scenes.length - 1, ease: "none" }, 0);

          /* The gallery moves sideways while the page scrolls down. */
          const track = document.querySelector<HTMLElement>("[data-track]");
          if (track) {
            const distance = () => track.scrollWidth - window.innerWidth;
            gsap.to(track, {
              x: () => -distance(),
              ease: "none",
              scrollTrigger: {
                trigger: "[data-gallery]",
                start: "top top",
                end: () => `+=${distance()}`,
                pin: true,
                scrub: 0.5,
                anticipatePin: 1,
                invalidateOnRefresh: true,
              },
            });
          }
        });

        /* On a phone the same beats play without the pin: scenes stack and
           fade as they come into view, and the gallery scrolls by thumb. */
        mm.add("(max-width: 767px)", () => {
          gsap.utils.toArray<HTMLElement>("[data-scene]").forEach((scene) => {
            // Starts readable rather than invisible: a scene that never gets
            // its trigger is still legible at this opacity.
            gsap.fromTo(
              scene,
              { opacity: 0.25, y: 26 },
              {
                opacity: 1,
                y: 0,
                duration: 0.9,
                ease: "power2.out",
                scrollTrigger: { trigger: scene, start: "top 92%" },
              },
            );
          });

          gsap.utils.toArray<HTMLElement>("[data-panel]").forEach((panel) => {
            gsap.fromTo(
              panel,
              { opacity: 0.4 },
              {
                opacity: 1,
                duration: 0.6,
                ease: "power1.out",
                scrollTrigger: { trigger: panel, start: "top 92%" },
              },
            );
          });
        });

        /* ---------------------------------------------------------------
           Craft: a slow parallax plate and two numbers that count once.
        --------------------------------------------------------------- */
        gsap.to("[data-parallax]", {
          yPercent: -14,
          ease: "none",
          scrollTrigger: { trigger: "[data-craft]", start: "top bottom", end: "bottom top", scrub: true },
        });

        gsap.utils.toArray<HTMLElement>("[data-count]").forEach((el) => {
          const target = Number(el.dataset.count ?? 0);
          const state = { value: 0 };
          gsap.to(state, {
            value: target,
            duration: 1.5,
            ease: "power2.out",
            snap: { value: 1 },
            onUpdate: () => {
              el.textContent = String(Math.round(state.value));
            },
            scrollTrigger: { trigger: el, start: "top 88%", once: true },
          });
        });

        /* Everything below the fold arrives in order, not all at once. */
        gsap.utils.toArray<HTMLElement>("[data-reveal]").forEach((el) => {
          gsap.to(el, {
            opacity: 1,
            y: 0,
            duration: 0.9,
            ease: "power2.out",
            scrollTrigger: { trigger: el, start: "top 88%" },
          });
        });

        /* The footer line runs on its own, slowly. */
        gsap.to("[data-marquee]", { xPercent: -50, duration: 30, ease: "none", repeat: -1 });
      });

      const root = document.documentElement;
      const dotX = gsap.quickTo("[data-cursor-dot]", "x", { duration: 0.12, ease: "power2" });
      const dotY = gsap.quickTo("[data-cursor-dot]", "y", { duration: 0.12, ease: "power2" });
      const ringX = gsap.quickTo("[data-cursor-ring]", "x", { duration: 0.45, ease: "power3" });
      const ringY = gsap.quickTo("[data-cursor-ring]", "y", { duration: 0.45, ease: "power3" });

      /* -----------------------------------------------------------------
         Cursor. Only on a device with a real pointer: the dot follows the
         hand, the ring trails it, and the ring changes shape over a link and
         over a photograph.
      ----------------------------------------------------------------- */
      const dot = document.querySelector<HTMLElement>("[data-cursor-dot]");
      const ring = document.querySelector<HTMLElement>("[data-cursor-ring]");
      const pointerMove = (event: PointerEvent) => {
        dotX(event.clientX);
        dotY(event.clientY);
        ringX(event.clientX);
        ringY(event.clientY);
        const node = event.target instanceof Element ? event.target.closest("[data-cursor], a, button") : null;
        const overImage = node?.getAttribute("data-cursor") === "image";
        root.classList.toggle("cursor-image", Boolean(overImage));
        root.classList.toggle("cursor-link", Boolean(node) && !overImage);
      };
      const pointerLeave = () => {
        if (dot) dot.style.opacity = "0";
        if (ring) ring.style.opacity = "0";
      };
      const pointerEnter = () => {
        if (dot) dot.style.opacity = "1";
        if (ring) ring.style.opacity = "1";
      };

      let cursorOn = false;
      if (dot && ring && window.matchMedia("(pointer: fine)").matches) {
        cursorOn = true;
        root.classList.add("has-cursor");
        dot.style.opacity = "0";
        ring.style.opacity = "0";
        window.addEventListener("pointermove", pointerMove, { passive: true });
        document.addEventListener("pointerleave", pointerLeave);
        document.addEventListener("pointerenter", pointerEnter);
      }

      // A hairline at the very top showing how far down the page you are.
      const progress = gsap.to("[data-progress]", {
        scaleX: 1,
        ease: "none",
        scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
      });

      stop = () => {
        if (cursorOn) {
          window.removeEventListener("pointermove", pointerMove);
          document.removeEventListener("pointerleave", pointerLeave);
          document.removeEventListener("pointerenter", pointerEnter);
          root.classList.remove("has-cursor", "cursor-image", "cursor-link");
        }
        progress.scrollTrigger?.kill();
        progress.kill();
        ctx.revert();
        gsap.ticker.remove(raf);
        lenis.destroy();
        ScrollTrigger.getAll().forEach((trigger) => trigger.kill());
      };
      } catch (error) {
        // If the motion layer cannot start, take the hidden states off and let
        // the stylesheet show the plain stacked page.
        document.documentElement.classList.remove("js", "has-cursor", "cursor-image", "cursor-link");
        console.error("Aurea motion layer failed to start", error);
      }
    })();

    return () => {
      cancelled = true;
      stop?.();
    };
  }, []);

  return null;
}
