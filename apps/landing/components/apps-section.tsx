import { PairingStrip } from "./pairing-strip";

const APPS = [
  {
    name: "Desktop",
    platform: "Windows",
    detail: "Tauri shell, library UI, tray, and media-server sidecar host.",
  },
  {
    name: "Mobile",
    platform: "Android phone",
    detail: "Expo client for browse, play, pairing, and send-to-TV handoff.",
  },
  {
    name: "Android TV",
    platform: "Living room",
    detail: "Kotlin app with Media3 playback and focus-friendly TV navigation.",
  },
] as const;

export function AppsSection() {
  return (
    <section id="apps" className="landing-section border-t border-landing-border/60">
      <div className="landing-container">
        <div className="max-w-2xl">
          <h2 className="text-3xl font-bold tracking-tight md:text-4xl">
            Three apps, one library
          </h2>
          <p className="landing-muted mt-4 text-lg">
            Each client talks to the same media server API. Scan once on the PC,
            pair your devices, and pick up where you left off.
          </p>
        </div>
        <ul className="mt-12 grid gap-6 lg:grid-cols-3">
          {APPS.map((app) => (
            <li key={app.name} className="landing-card flex flex-col">
              <p className="text-xs font-semibold uppercase tracking-widest text-landing-accent">
                {app.platform}
              </p>
              <h3 className="mt-2 text-xl font-semibold">{app.name}</h3>
              <p className="landing-muted mt-3 flex-1">{app.detail}</p>
            </li>
          ))}
        </ul>
        <PairingStrip />
      </div>
    </section>
  );
}