# Aurea

The brand site for Aurea, a small-batch candle house. This folder is a
standalone static site so it can live at its own address, separate from the
Kestrel suite.

- `index.html` - the page
- `styles.css` - the whole stylesheet, including the reduced-motion fallbacks
- `main.js` - GSAP and Lenis choreography: masked hero reveal, pinned scenes,
  horizontal gallery, parallax, counters, marquee, custom cursor
- `vendor/` - GSAP, ScrollTrigger and Lenis, committed so the page has no
  third-party dependency at runtime
- `images/` - the photographs, WebP at the widths they are displayed at

Photography credits and licences: `../docs/PHOTO-CREDITS.md`.

The same page also renders inside the suite at `/brand`; this copy is the one
that is deployed on its own.
