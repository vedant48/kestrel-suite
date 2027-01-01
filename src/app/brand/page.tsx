import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { BrandMotion } from "@/components/brand/reveal";
import "./brand.css";

export const metadata = {
  title: "Aurea - Small batch candles",
  description: "Hand poured candles and home fragrance, made in small batches in Kochi.",
};

const collection = [
  { name: "Monsoon Fig", notes: "Fig leaf, wet earth, cedar", price: "2,400", tint: "linear-gradient(160deg,#d9c7a9,#a8825f 55%,#6d4b33)" },
  { name: "Kerala Vetiver", notes: "Vetiver root, black tea, smoke", price: "2,600", tint: "linear-gradient(160deg,#cfd6c0,#8b9578 55%,#4b5440)" },
  { name: "Coastal Salt", notes: "Sea salt, neroli, driftwood", price: "2,200", tint: "linear-gradient(160deg,#dfe6e6,#a9bcbe 55%,#5f7578)" },
  { name: "Winter Oud", notes: "Oud, cardamom, amber", price: "3,100", tint: "linear-gradient(160deg,#e0c9b8,#a9744f 55%,#5c3524)" },
];

const ritual = [
  { title: "Trim", copy: "Cut the wick to a quarter inch. A short wick burns slow and even." },
  { title: "Light", copy: "Let the first burn reach the rim, about two hours. Wax has a memory." },
  { title: "Rest", copy: "Snuff it out. The fragrance keeps working for a while after the flame is gone." },
];

export default function BrandPage() {
  return (
    <div className="brand-page grain min-h-dvh overflow-x-hidden">
      <header className="sticky top-0 z-30 border-b border-[#17130f]/10 bg-[#f3ede3]/85 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-4">
          <span className="brand-serif text-2xl tracking-[0.18em]">AUREA</span>
          <nav className="hidden items-center gap-7 text-[13px] text-[#17130f]/70 sm:flex">
            <a href="#collection" className="hover:text-[#17130f]">Collection</a>
            <a href="#ritual" className="hover:text-[#17130f]">The ritual</a>
            <a href="#craft" className="hover:text-[#17130f]">Craft</a>
          </nav>
          <a href="#collection" className="rounded-full bg-[#17130f] px-4 py-2 text-[12px] uppercase tracking-[0.14em] text-[#f3ede3]">
            Shop
          </a>
        </div>
      </header>

      <BrandMotion>
        <section data-hero className="relative mx-auto grid max-w-6xl gap-10 px-5 pb-16 pt-12 sm:pt-20 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
          <div>
            <p data-reveal className="text-[11px] uppercase tracking-[0.32em] text-[#17130f]/50">Small batch · Kochi</p>
            <h1 data-reveal className="brand-serif mt-5 text-[13vw] leading-[0.9] sm:text-6xl lg:text-7xl">
              Light,
              <br />
              poured slowly.
            </h1>
            <p data-reveal className="mt-6 max-w-md text-[15px] leading-relaxed text-[#17130f]/70">
              Coconut and soy wax, cotton wicks, fragrance oils blended by hand. Sixty hours of burn in
              every jar, and nothing in it you would not want in your home.
            </p>
            <div data-reveal className="mt-8 flex flex-wrap items-center gap-3">
              <a href="#collection" className="inline-flex items-center gap-2 rounded-full bg-[#b4552f] px-6 py-3 text-[13px] uppercase tracking-[0.14em] text-[#f8f3ea]">
                Explore the collection <ArrowRight className="h-4 w-4" />
              </a>
              <span className="text-[12px] text-[#17130f]/55">Free shipping over 2,500</span>
            </div>
          </div>

          <div className="relative flex items-center justify-center py-10">
            <div data-hero-glow className="absolute h-[420px] w-[420px] rounded-full bg-[radial-gradient(closest-side,rgba(180,85,47,0.28),transparent)] blur-2xl" />
            <div className="relative h-[360px] w-[240px]">
              <div className="jar h-full w-full">
                <span className="wick" />
                <span className="flame" />
                <div className="absolute inset-x-6 bottom-10 rounded-full bg-[#f3ede3]/70 px-3 py-2 text-center">
                  <p className="brand-serif text-lg leading-none">Monsoon Fig</p>
                  <p className="mt-1 text-[9px] uppercase tracking-[0.2em] text-[#17130f]/60">220 g · 60 h</p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="border-y border-[#17130f]/10 bg-[#e6dbc9]">
          <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 text-[12px] uppercase tracking-[0.18em] text-[#17130f]/60 sm:grid-cols-4">
            <span>Hand poured</span>
            <span>100% natural wax</span>
            <span>60 hour burn</span>
            <span>Refillable vessels</span>
          </div>
        </section>

        <section id="collection" className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="brand-serif text-4xl sm:text-5xl">The collection</h2>
            <p className="max-w-sm text-[13px] leading-relaxed text-[#17130f]/60">
              Four scents for the year. Each jar is numbered by the batch it came from.
            </p>
          </div>
          <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {collection.map((item) => (
              <article key={item.name} data-card className="group">
                <div className="relative aspect-[4/5] overflow-hidden rounded-[1.4rem]" style={{ background: item.tint }}>
                  <div className="absolute inset-0 bg-[radial-gradient(120%_60%_at_30%_10%,rgba(255,255,255,0.45),transparent_60%)]" />
                  <div className="absolute inset-x-0 bottom-0 flex translate-y-2 items-center justify-between px-4 pb-4 text-[#f8f3ea] opacity-0 transition-all duration-300 group-hover:translate-y-0 group-hover:opacity-100">
                    <span className="text-[11px] uppercase tracking-[0.16em]">Add to bag</span>
                    <ArrowRight className="h-4 w-4" />
                  </div>
                </div>
                <div className="mt-3 flex items-baseline justify-between">
                  <h3 className="brand-serif text-xl">{item.name}</h3>
                  <span className="text-[12px] text-[#17130f]/60">₹{item.price}</span>
                </div>
                <p className="mt-0.5 text-[12px] text-[#17130f]/50">{item.notes}</p>
              </article>
            ))}
          </div>
        </section>

        {/*
          Full viewport height on purpose: this section is pinned while its three
          steps fade in, and a shorter section let the next (cream) section show
          through underneath it while it was pinned.
        */}
        <section
          id="ritual"
          data-ritual
          className="relative flex min-h-dvh items-center border-y border-[#17130f]/10 bg-[#17130f] text-[#f3ede3]"
        >
          <div className="mx-auto w-full max-w-6xl px-5 py-16">
            <p className="text-[11px] uppercase tracking-[0.3em] text-[#f3ede3]/50">The ritual</p>
            <h2 className="brand-serif mt-4 max-w-2xl text-4xl leading-tight sm:text-5xl">
              A candle is not a product you use up. It is a room you come back to.
            </h2>
            <div className="mt-12 h-px w-full bg-[#f3ede3]/20">
              <div data-ritual-progress className="h-px origin-left scale-x-0 bg-[#b4552f]" />
            </div>
            <div className="mt-10 grid gap-8 sm:grid-cols-3">
              {ritual.map((step, index) => (
                <div key={step.title} data-ritual-step>
                  <span className="text-[11px] uppercase tracking-[0.24em] text-[#b4552f]">0{index + 1}</span>
                  <h3 className="brand-serif mt-2 text-2xl">{step.title}</h3>
                  <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-[#f3ede3]/65">{step.copy}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section id="craft" className="mx-auto max-w-6xl px-5 py-16 sm:py-24">
          <div className="grid gap-10 lg:grid-cols-2 lg:items-center">
            <div>
              <h2 className="brand-serif text-4xl sm:text-5xl">Made in a room with two windows.</h2>
              <p className="mt-5 max-w-md text-[14px] leading-relaxed text-[#17130f]/65">
                Every batch is poured by four people in Fort Kochi. We buy wax by the sack, blend
                fragrance in small lots, and let each jar cure for a week before it is boxed. If a pour
                goes wrong, it does not leave the room.
              </p>
              <dl className="mt-8 grid grid-cols-3 gap-6">
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.2em] text-[#17130f]/45">Wax</dt>
                  <dd className="brand-serif mt-1 text-2xl">Coconut</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.2em] text-[#17130f]/45">Burn</dt>
                  <dd className="brand-serif mt-1 text-2xl">60 h</dd>
                </div>
                <div>
                  <dt className="text-[10px] uppercase tracking-[0.2em] text-[#17130f]/45">Batch</dt>
                  <dd className="brand-serif mt-1 text-2xl">40 jars</dd>
                </div>
              </dl>
            </div>
            <div className="relative aspect-[5/4] overflow-hidden rounded-[1.6rem] bg-[linear-gradient(140deg,#d9c7a9,#8d6a4a_60%,#3f2b1f)]">
              <div className="absolute inset-0 bg-[radial-gradient(80%_50%_at_20%_15%,rgba(255,255,255,0.5),transparent_60%)]" />
              <div className="absolute bottom-6 left-6 rounded-full bg-[#f3ede3]/90 px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-[#17130f]/70">
                Batch 042 · Winter Oud
              </div>
            </div>
          </div>
        </section>

        <footer className="border-t border-[#17130f]/10 bg-[#e6dbc9]">
          <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="brand-serif text-2xl tracking-[0.18em]">AUREA</span>
              <p className="mt-1 text-[11px] text-[#17130f]/50">Fort Kochi, Kerala · hello@aurea.example</p>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#17130f]/55">
              <span>Shipping</span>
              <span>Refills</span>
              <span>Instagram</span>
              <Link href="/login" className="rounded-full border border-[#17130f]/20 px-3 py-1">Kestrel suite</Link>
            </div>
          </div>
        </footer>
      </BrandMotion>
    </div>
  );
}
