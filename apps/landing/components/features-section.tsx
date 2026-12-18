const FEATURES = [
  {
    title: "LAN library",
    description:
      "Point the desktop app at folders on your PC. Movies and TV stay on your network—no cloud upload.",
  },
  {
    title: "Pair with a PIN",
    description:
      "Phone and TV discover the server on Wi‑Fi. Enter a short PIN once, then trusted devices stay connected.",
  },
  {
    title: "Play on TV",
    description:
      "Start on your phone and continue on Android TV. Direct play when codecs match; remux or HLS when needed.",
  },
  {
    title: "Memories & Watch on",
    description:
      "Save moments while watching and see where titles stream with your region and provider preferences.",
  },
] as const;

export function FeaturesSection() {
  return (
    <section id="features" className="landing-section border-t border-landing-border/60">
      <div className="landing-container">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            What Plix TV does
          </h2>
          <p className="landing-muted mt-4 text-lg">
            A Rust media server sidecar, a Windows desktop shell, and clients for your
            phone and living-room TV—built to feel like one product.
          </p>
        </div>
        <ul className="mt-12 grid gap-6 md:grid-cols-2">
          {FEATURES.map((feature) => (
            <li key={feature.title} className="landing-card">
              <h3 className="text-lg font-semibold">{feature.title}</h3>
              <p className="landing-muted mt-3">{feature.description}</p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}