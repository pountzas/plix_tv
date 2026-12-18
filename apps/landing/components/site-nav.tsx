import Link from "next/link";
import { NAV_LINKS } from "./constants";
import { MobileMenu } from "./mobile-menu";
import { PlixLogo } from "./plix-logo";

export function SiteNav() {
  return (
    <header className="sticky top-0 z-40 border-b border-landing-border/80 bg-landing-bg/90 backdrop-blur">
      <div className="landing-container flex h-16 items-center justify-between md:h-[4.5rem]">
        <Link href="/" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <PlixLogo />
          <span>Plix TV</span>
        </Link>

        <nav className="hidden items-center gap-8 md:flex" aria-label="Primary">
          {NAV_LINKS.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="text-sm font-medium text-landing-muted transition hover:text-landing-text"
              {...(link.external
                ? { target: "_blank", rel: "noopener noreferrer" }
                : {})}
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <a href="#downloads" className="landing-cta hidden md:inline-flex">
            Download
          </a>
          <MobileMenu />
        </div>
      </div>
    </header>
  );
}