import { ProductShowcase } from "./product-showcase";

export function HeroSection() {
  return (
    <section className="landing-section pt-12 md:pt-20">
      <div className="landing-container grid gap-12 lg:grid-cols-2 lg:items-center lg:gap-16">
        <div className="max-w-xl">
          <p className="text-sm font-semibold uppercase tracking-widest text-landing-accent">
            Self-hosted media
          </p>
          <h1 className="mt-4 text-4xl font-bold tracking-tight md:text-5xl lg:text-[3.25rem] lg:leading-tight">
            Your movies and shows, on every screen at home.
          </h1>
          <p className="mt-5 text-lg text-landing-muted">
            Plix TV runs a media server on your PC, pairs phone and Android TV with
            a PIN, and keeps one library in sync across the apps you already use.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <a href="#downloads" className="landing-cta">
              Download apps
            </a>
            <a href="#features" className="landing-cta-secondary">
              See what it does
            </a>
          </div>
        </div>
        <ProductShowcase />
      </div>
    </section>
  );
}