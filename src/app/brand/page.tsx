import Link from "next/link";
import { BrandExperience } from "@/components/brand/experience";
import "./brand.css";

export const metadata = {
  title: "Aurea - Small batch candles",
  description: "Hand poured candles and home fragrance, made in small batches in Fort Kochi.",
};

const scenes = [
  {
    no: "01",
    label: "The pour",
    title: "Wax at sixty degrees,\npoured in one motion.",
    copy: "Coconut and soy, melted in ten kilo lots. Each vessel is filled by hand and tapped twice to break the bubbles before it sets.",
  },
  {
    no: "02",
    label: "The cure",
    title: "A week in the dark\nbefore a wick is lit.",
    copy: "Fragrance needs time to bind to wax. Jars rest on a shelf, labelled by batch, until the scent stops moving.",
  },
  {
    no: "03",
    label: "The burn",
    title: "Sixty hours, and the last\nhour smells like the first.",
    copy: "A cotton wick, trimmed short, and a vessel heavy enough to hold the heat without cracking.",
  },
];

const scents = [
  {
    no: "01",
    name: "Monsoon Fig",
    notes: "Fig leaf / wet earth / cedar",
    price: "2,400",
    size: "220 g · 60 h",
    image: "/aurea/scent-fig-900.webp",
    height: 1350,
    alt: "A lit candle in a frosted glass jar, photographed in low light",
  },
  {
    no: "02",
    name: "Kerala Vetiver",
    notes: "Vetiver root / black tea / smoke",
    price: "2,600",
    size: "220 g · 60 h",
    image: "/aurea/scent-vetiver-900.webp",
    height: 1350,
    alt: "A white candle on a pale table, soft daylight",
  },
  {
    no: "03",
    name: "Coastal Salt",
    notes: "Sea salt / neroli / driftwood",
    price: "2,200",
    size: "220 g · 60 h",
    image: "/aurea/scent-salt-900.webp",
    height: 1196,
    alt: "A candle in a dark vessel on a wooden holder",
  },
];

const marquee = "AUREA · SMALL BATCH · FORT KOCHI · POURED BY HAND · ";

export default function BrandPage() {
  return (
    <div className="brand-page">
      {/*
        Runs before the page paints: marks the document as scripted so the
        stylesheet can hide the things that are about to animate in, and
        remembers a visit so a returning reader never sits through the curtain.
      */}
      <script
        dangerouslySetInnerHTML={{
          __html:
            "try{var d=document.documentElement;d.classList.add('js');if(sessionStorage.getItem('aurea:seen')){d.dataset.aurea='seen'}else{sessionStorage.setItem('aurea:seen','1')}}catch(e){}",
        }}
      />

      <div className="curtain" aria-hidden="true">
        <span className="curtain-word">Aurea</span>
      </div>
      <div className="progress" aria-hidden="true">
        <span data-progress />
      </div>

      <div className="cursor-dot" data-cursor-dot aria-hidden="true" />
      <div className="cursor-ring" data-cursor-ring aria-hidden="true">
        <span>View</span>
      </div>

      <link rel="preload" as="image" href="/aurea/hero-900.webp" fetchPriority="high" />

      <header className="nav">
        <a className="nav-word" href="#top">
          Aurea
        </a>
        <nav className="nav-links" aria-label="Sections">
          <a href="#pour">The pour</a>
          <a href="#collection">Collection</a>
          <a href="#craft">Craft</a>
        </nav>
        <a className="nav-cta" href="#collection">
          Shop
        </a>
      </header>

      <main id="top">
        <section className="hero" data-hero>
          <div className="hero-copy">
            <p className="eyebrow" data-hero-meta>
              Small batch · Fort Kochi · Since 2019
            </p>
            <h1 className="hero-title" data-hero-title>
              <span className="mask">
                <span className="mask-line" data-line>
                  Light,
                </span>
              </span>
              <span className="mask">
                <span className="mask-line" data-line>
                  poured
                </span>
              </span>
              <span className="mask">
                <span className="mask-line" data-line>
                  slowly.
                </span>
              </span>
            </h1>
            <p className="hero-sub" data-hero-sub>
              Coconut and soy wax, cotton wicks, fragrance blended by hand in lots of forty.
              Sixty hours of burn in every vessel, and nothing in it you would not want in your home.
            </p>
            <div className="hero-cta" data-hero-cta>
              <a className="button" href="#collection">
                Explore the collection
              </a>
              <span className="hero-note">Free shipping over 2,500</span>
            </div>
          </div>

          <figure className="hero-media" data-hero-media data-cursor="image">
            <img
              src="/aurea/hero-1800.webp"
              srcSet="/aurea/hero-900.webp 900w, /aurea/hero-1800.webp 1800w"
              sizes="(min-width: 900px) 46vw, 100vw"
              width={1800}
              height={2700}
              alt="A single candle burning in a dark room"
              fetchPriority="high"
              decoding="async"
            />
            <figcaption>
              <span>Batch 042</span>
              <span>Fort Kochi</span>
            </figcaption>
          </figure>
        </section>

        <section className="band" aria-label="What every candle is">
          <ul>
            <li>Hand poured</li>
            <li>Natural wax</li>
            <li>60 hour burn</li>
            <li>Refillable vessels</li>
          </ul>
        </section>

        <section className="story" id="pour" data-story>
          <div className="story-inner">
            <div className="story-head">
              <p className="eyebrow">The pour</p>
              <div className="story-rail">
                <span data-story-rail />
              </div>
            </div>

            <div className="scenes">
              {scenes.map((scene) => (
                <article className="scene" data-scene key={scene.no}>
                  <span className="scene-no">{scene.no}</span>
                  <div>
                    <p className="eyebrow">{scene.label}</p>
                    <h2 className="scene-title">
                      {scene.title.split("\n").map((line) => (
                        <span className="mask" key={line}>
                          <span>{line}</span>
                        </span>
                      ))}
                    </h2>
                    <p className="scene-copy">{scene.copy}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="gallery" id="collection" data-gallery>
          <div className="gallery-head">
            <p className="eyebrow">The collection</p>
            <h2 className="section-title">Three scents for the year.</h2>
          </div>

          <div className="track" data-track>
            {scents.map((scent) => (
              <article className="panel" data-panel data-cursor="image" key={scent.no}>
                <div className="panel-media">
                  <img
                    src={scent.image}
                    width={900}
                    height={scent.height}
                    alt={scent.alt}
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div className="panel-top">
                  <span className="panel-no">{scent.no}</span>
                  <span className="panel-size">{scent.size}</span>
                </div>
                <h3 className="panel-name">{scent.name}</h3>
                <p className="panel-notes">{scent.notes}</p>
                <div className="panel-foot">
                  <span>₹{scent.price}</span>
                  <span className="panel-link">Add to bag</span>
                </div>
              </article>
            ))}
          </div>
          <p className="gallery-hint">Scroll to move sideways</p>
        </section>

        <section className="craft" id="craft" data-craft>
          <div className="craft-copy">
            <p className="eyebrow" data-reveal>
              The room
            </p>
            <h2 className="section-title" data-reveal>
              Made in a room
              <br />
              with two windows.
            </h2>
            <p className="craft-body" data-reveal>
              Four people pour every batch in Fort Kochi. Wax arrives by the sack, fragrance is blended
              in small lots, and each jar cures for a week before it is boxed. If a pour goes wrong it
              does not leave the room.
            </p>
            <dl className="stats">
              <div data-reveal>
                <dt>Jars a week</dt>
                <dd>
                  <span data-count="40">40</span>
                </dd>
              </div>
              <div data-reveal>
                <dt>Hours of burn</dt>
                <dd>
                  <span data-count="60">60</span>
                </dd>
              </div>
            </dl>
          </div>

          <div className="craft-media" data-reveal>
            <figure className="craft-main" data-parallax data-cursor="image">
              <img
                src="/aurea/craft-pour-1100.webp"
                width={1100}
                height={733}
                alt="Wax being poured from a metal pitcher"
                loading="lazy"
                decoding="async"
              />
            </figure>
            <figure className="craft-inset" data-cursor="image">
              <img
                src="/aurea/craft-wick-1100.webp"
                width={1100}
                height={731}
                alt="Rows of freshly poured candles with their wicks set"
                loading="lazy"
                decoding="async"
              />
            </figure>
          </div>
        </section>

        <section className="quote">
          <figure className="close-media" data-cursor="image" data-reveal>
            <img
              src="/aurea/close-1400.webp"
              width={1400}
              height={933}
              alt="Two hands cupped around a lit candle"
              loading="lazy"
              decoding="async"
            />
          </figure>
          <blockquote data-reveal>
            <p>“The only candle I have bought twice. It smells like the rain starting.”</p>
            <footer>Meera R. · Bengaluru</footer>
          </blockquote>
        </section>

        <footer className="foot">
          <div className="marquee" aria-hidden="true">
            <div className="marquee-track" data-marquee>
              <span>{marquee.repeat(3)}</span>
              <span>{marquee.repeat(3)}</span>
            </div>
          </div>

          <div className="foot-grid">
            <div className="foot-brand">
              <span className="foot-word">Aurea</span>
              <p className="foot-note">
                Candles poured by four people in a room with two windows.
                <br />
                Fort Kochi, Kerala.
              </p>
            </div>

            <nav className="foot-col" aria-label="Collection">
              <h2>Collection</h2>
              <a href="#collection">Monsoon Fig</a>
              <a href="#collection">Kerala Vetiver</a>
              <a href="#collection">Coastal Salt</a>
              <a href="#collection">Refills</a>
            </nav>

            <nav className="foot-col" aria-label="House">
              <h2>The house</h2>
              <a href="#pour">The pour</a>
              <a href="#craft">The room</a>
              <span>Stockists</span>
              <span>Shipping and returns</span>
            </nav>

            <div className="foot-col">
              <h2>Say hello</h2>
              <a href="mailto:hello@aurea.example">hello@aurea.example</a>
              <span>+91 484 000 0000</span>
              <span>Instagram</span>
              <Link href="/login">Kestrel suite</Link>
            </div>
          </div>

          <div className="foot-base">
            <span>© {new Date().getFullYear()} Aurea Home Fragrance</span>
            <span>
              Photography under the Unsplash License, credits in the repository
            </span>
            <a href="#top">Back to top</a>
          </div>
        </footer>
      </main>

      <BrandExperience />
    </div>
  );
}
