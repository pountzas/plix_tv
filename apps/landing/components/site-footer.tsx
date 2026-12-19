import { GITHUB_REPO_URL } from "./constants";
import { PlixLogo } from "./plix-logo";

export function SiteFooter() {
  return (
    <footer className="border-t border-landing-border/60 py-12">
      <div className="landing-container flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-2.5 font-semibold">
          <PlixLogo />
          <span>Plix TV</span>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-landing-muted" aria-label="Footer">
          <a href="#features" className="hover:text-landing-text">
            Features
          </a>
          <a href="#apps" className="hover:text-landing-text">
            Apps
          </a>
          <a href="#downloads" className="hover:text-landing-text">
            Downloads
          </a>
          <a
            href={GITHUB_REPO_URL}
            className="hover:text-landing-text"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub
          </a>
        </nav>
        <p className="text-sm text-landing-muted">
          © {new Date().getFullYear()} Plix TV. Self-hosted media for your LAN.
        </p>
      </div>
    </footer>
  );
}