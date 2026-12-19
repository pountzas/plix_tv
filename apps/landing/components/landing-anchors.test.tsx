import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HeroSection } from "./hero-section";
import { SiteNav } from "./site-nav";

describe("landing CTA anchors", () => {
  it("renders nav and hero actions as anchor links with href", () => {
    render(<SiteNav />);
    const header = screen.getByRole("banner");
    const navDownload = within(header).getByRole("link", {
      name: "Download",
    });
    expect(navDownload.tagName).toBe("A");
    expect(navDownload).toHaveAttribute("href", "#downloads");

    render(<HeroSection />);
    const downloadApps = screen.getByRole("link", {
      name: "Download apps",
    });
    const seeWhat = screen.getByRole("link", {
      name: "See what it does",
    });

    expect(downloadApps.tagName).toBe("A");
    expect(downloadApps).toHaveAttribute("href", "#downloads");
    expect(seeWhat.tagName).toBe("A");
    expect(seeWhat).toHaveAttribute("href", "#features");
  });
});