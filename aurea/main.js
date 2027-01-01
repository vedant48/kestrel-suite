/*
  Aurea - scroll choreography for the standalone site.

  Same rules as the page inside the suite: one timeline per section, anything
  tied to the scroll position is scrubbed, and only transforms and opacity are
  animated. If the visitor asks for reduced motion this file returns before it
  touches anything, and the stylesheet leaves the page finished.
*/
(function () {
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduce.matches) return;

  try {

  var gsap = window.gsap;
  var ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // Lenis moves the page; ScrollTrigger follows it.
  var lenis = new window.Lenis({ lerp: 0.09, wheelMultiplier: 1, touchMultiplier: 1.4 });
  lenis.on("scroll", ScrollTrigger.update);
  var raf = function (time) {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(raf);
  gsap.ticker.lagSmoothing(0);

  var root = document.documentElement;

  /* ------------------------------------------------------------------ hero */
  gsap
    .timeline({ delay: 0.5, defaults: { ease: "expo.out", duration: 1.2 } })
    .to("[data-line]", { y: 0, stagger: 0.085 })
    .to("[data-hero-sub]", { opacity: 1, y: 0, duration: 0.9 }, "-=0.75")
    .to("[data-hero-cta]", { opacity: 1, y: 0, duration: 0.9 }, "-=0.8")
    .to("[data-hero-meta]", { opacity: 1, duration: 0.8 }, "-=0.7");

  gsap.fromTo(
    "[data-hero-media] img",
    { scale: 1.08 },
    {
      scale: 1,
      ease: "none",
      scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
    },
  );

  gsap.to("[data-hero-title]", {
    yPercent: 12,
    opacity: 0.35,
    ease: "none",
    scrollTrigger: { trigger: "[data-hero]", start: "top top", end: "bottom top", scrub: true },
  });

  /* ----------------------------------------------------------- the pour */
  var mm = gsap.matchMedia();

  mm.add("(min-width: 768px)", function () {
    var scenes = gsap.utils.toArray("[data-scene]");
    gsap.set(scenes.slice(1), { opacity: 0, yPercent: 6 });

    var story = gsap.timeline({
      scrollTrigger: {
        trigger: "[data-story]",
        start: "top top",
        end: function () {
          return "+=" + (scenes.length - 1) * window.innerHeight;
        },
        pin: true,
        scrub: 0.6,
        anticipatePin: 1,
        invalidateOnRefresh: true,
      },
    });

    scenes.forEach(function (scene, index) {
      if (index === 0) return;
      story
        .to(scenes[index - 1], { opacity: 0, yPercent: -6, duration: 1 }, index - 1)
        .to(scene, { opacity: 1, yPercent: 0, duration: 1 }, index - 1);
    });

    story.to("[data-story-rail]", { scaleX: 1, duration: scenes.length - 1, ease: "none" }, 0);

    var track = document.querySelector("[data-track]");
    if (track) {
      var distance = function () {
        return track.scrollWidth - window.innerWidth;
      };
      gsap.to(track, {
        x: function () {
          return -distance();
        },
        ease: "none",
        scrollTrigger: {
          trigger: "[data-gallery]",
          start: "top top",
          end: function () {
            return "+=" + distance();
          },
          pin: true,
          scrub: 0.5,
          anticipatePin: 1,
          invalidateOnRefresh: true,
        },
      });
    }
  });

  mm.add("(max-width: 767px)", function () {
    gsap.utils.toArray("[data-scene]").forEach(function (scene) {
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

    gsap.utils.toArray("[data-panel]").forEach(function (panel) {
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

  /* --------------------------------------------------------------- craft */
  gsap.to("[data-parallax]", {
    yPercent: -14,
    ease: "none",
    scrollTrigger: { trigger: "[data-craft]", start: "top bottom", end: "bottom top", scrub: true },
  });

  gsap.utils.toArray("[data-count]").forEach(function (el) {
    var target = Number(el.dataset.count || 0);
    var state = { value: 0 };
    gsap.to(state, {
      value: target,
      duration: 1.5,
      ease: "power2.out",
      snap: { value: 1 },
      onUpdate: function () {
        el.textContent = String(Math.round(state.value));
      },
      scrollTrigger: { trigger: el, start: "top 88%", once: true },
    });
  });

  gsap.utils.toArray("[data-reveal]").forEach(function (el) {
    gsap.to(el, {
      opacity: 1,
      y: 0,
      duration: 0.9,
      ease: "power2.out",
      scrollTrigger: { trigger: el, start: "top 88%" },
    });
  });

  gsap.to("[data-marquee]", { xPercent: -50, duration: 30, ease: "none", repeat: -1 });

  gsap.to("[data-progress]", {
    scaleX: 1,
    ease: "none",
    scrollTrigger: { start: 0, end: "max", scrub: 0.3 },
  });

  /* -------------------------------------------------------------- cursor */
  var dot = document.querySelector("[data-cursor-dot]");
  var ring = document.querySelector("[data-cursor-ring]");

  if (dot && ring && window.matchMedia("(pointer: fine)").matches) {
    root.classList.add("has-cursor");
    dot.style.opacity = "0";
    ring.style.opacity = "0";

    var dotX = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power2" });
    var dotY = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power2" });
    var ringX = gsap.quickTo(ring, "x", { duration: 0.45, ease: "power3" });
    var ringY = gsap.quickTo(ring, "y", { duration: 0.45, ease: "power3" });

    window.addEventListener(
      "pointermove",
      function (event) {
        dotX(event.clientX);
        dotY(event.clientY);
        ringX(event.clientX);
        ringY(event.clientY);
        dot.style.opacity = "1";
        ring.style.opacity = "1";

        var node = event.target instanceof Element ? event.target.closest("[data-cursor], a, button") : null;
        var overImage = node && node.getAttribute("data-cursor") === "image";
        root.classList.toggle("cursor-image", Boolean(overImage));
        root.classList.toggle("cursor-link", Boolean(node) && !overImage);
      },
      { passive: true },
    );

    document.addEventListener("pointerleave", function () {
      dot.style.opacity = "0";
      ring.style.opacity = "0";
    });
  }
  } catch (error) {
    // If the motion layer cannot start, take the hidden states off so the
    // stylesheet shows the plain stacked page instead of a half-broken one.
    document.documentElement.classList.remove("js", "has-cursor", "cursor-image", "cursor-link");
    console.error("Aurea motion layer failed to start", error);
  }
})();
