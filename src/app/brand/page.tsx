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
  { no: "01", name: "Monsoon Fig", notes: "Fig leaf / wet earth / cedar", price: "2,400", size: "220 g · 60 h" },
  { no: "02", name: "Kerala Vetiver", notes: "Vetiver root / black tea / smoke", price: "2,600", size: "220 g · 60 h" },
  { no: "03", name: "Coastal Salt", notes: "Sea salt / neroli / driftwood", price: "2,200", size: "220 g · 60 h" },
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

          <figure className="hero-plate" data-hero-plate aria-label="Monsoon Fig, 220 grams, sixty hour burn">
            <div className="plate">
              <span className="plate-no">01</span>
              <span className="plate-name">Monsoon Fig</span>
              <span className="plate-meta">220 g · 60 h</span>
            </div>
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
              <article className="panel" data-panel key={scent.no}>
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

          <div className="craft-plate-wrap" data-reveal>
            <div className="craft-plate" data-parallax>
              <span className="craft-plate-label">Batch 042 · Winter Oud</span>
            </div>
          </div>
        </section>

        <section className="quote">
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
            <div>
              <span className="nav-word">Aurea</span>
              <p className="foot-note">Fort Kochi, Kerala · hello@aurea.example</p>
            </div>
            <div className="foot-links">
              <span>Shipping</span>
              <span>Refills</span>
              <span>Instagram</span>
              <Link href="/login">Kestrel suite</Link>
            </div>
          </div>
        </footer>
      </main>

      <BrandExperience />
    </div>
  );
}
