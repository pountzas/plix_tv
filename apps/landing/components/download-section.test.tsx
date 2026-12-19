import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { DownloadsResult } from "@/lib/releases";
import { DownloadSection } from "./download-section";

const sampleDownloads: DownloadsResult = {
  desktop: {
    version: "0.4.0",
    releasePageUrl: "https://github.com/pountzas/plix_tv/releases/tag/desktop-v0.4.0",
    assetUrl: null,
  },
  mobile: {
    version: "1.2.0",
    releasePageUrl: "https://github.com/pountzas/plix_tv/releases/tag/mobile-v1.2.0",
    assetUrl:
      "https://github.com/pountzas/plix_tv/releases/download/mobile-v1.2.0/plix-mobile-1.2.0.apk",
  },
  androidTv: {
    version: "0.6.0",
    releasePageUrl:
      "https://github.com/pountzas/plix_tv/releases/tag/android-tv-v0.6.0",
    assetUrl:
      "https://github.com/pountzas/plix_tv/releases/download/android-tv-v0.6.0/android-tv-release.apk",
  },
};

describe("DownloadSection", () => {
  it("renders download actions as anchor links with href", () => {
    render(<DownloadSection downloads={sampleDownloads} />);

    const section = screen.getByRole("region", { name: "Download Plix TV" });
    const links = within(section).getAllByRole("link");
    expect(links.length).toBe(3);
    for (const link of links) {
      expect(link).toHaveAttribute("href");
      expect(link.tagName).toBe("A");
    }
  });
});