import type { ReactNode } from "react";
import {
  type AppDownload,
  type DownloadAppKey,
  type DownloadsResult,
  downloadHref,
} from "@/lib/releases";
import { WINDOWS_FALLBACK_NOTE } from "./constants";

type DownloadSectionProps = {
  downloads: DownloadsResult;
};

type CardConfig = {
  key: DownloadAppKey;
  title: string;
  platform: string;
  downloadLabel: string;
  icon: ReactNode;
};

const CARDS: CardConfig[] = [
  {
    key: "desktop",
    title: "Windows desktop",
    platform: "PC sidecar host",
    downloadLabel: "Download for Windows",
    icon: (
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#1F2028" stroke="#2E3039" />
        <path fill="#9DA3AE" d="M8 10h7v7H8zm9 0h7v7h-7zM8 19h7v7H8zm9 0h7v7h-7z" />
      </svg>
    ),
  },
  {
    key: "mobile",
    title: "Android phone",
    platform: "Expo client",
    downloadLabel: "Download APK",
    icon: (
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#1F2028" stroke="#2E3039" />
        <path
          fill="#9DA3AE"
          d="M12 10c-1 1.2-1.5 2.8-1.5 4.5v3c0 1.7.5 3.3 1.5 4.5l1-1.2c-.8-.9-1.2-2.1-1.2-3.3v-3c0-1.2.4-2.4 1.2-3.3L12 10zm8 0l-1 1.2c.8.9 1.2 2.1 1.2 3.3v3c0 1.2-.4 2.4-1.2 3.3l1 1.2c1-1.2 1.5-2.8 1.5-4.5v-3c0-1.7-.5-3.3-1.5-4.5z"
        />
        <circle cx="14" cy="13" r="1.2" fill="#C084FC" />
        <circle cx="18" cy="13" r="1.2" fill="#C084FC" />
      </svg>
    ),
  },
  {
    key: "androidTv",
    title: "Android TV",
    platform: "Living room",
    downloadLabel: "Download APK",
    icon: (
      <svg width="32" height="32" viewBox="0 0 32 32" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#1F2028" stroke="#2E3039" />
        <rect x="7" y="11" width="18" height="12" rx="2" fill="#9DA3AE" />
        <path d="M6 24h20" stroke="#6C727F" strokeWidth="2" strokeLinecap="round" />
      </svg>
    ),
  },
];

function isFallbackDownload(entry: AppDownload): boolean {
  return entry.assetUrl == null;
}

function cardNote(key: DownloadAppKey, entry: AppDownload): string | null {
  if (!isFallbackDownload(entry)) {
    return null;
  }
  if (key === "desktop") {
    return WINDOWS_FALLBACK_NOTE;
  }
  return "Open the latest release on GitHub to download.";
}

export function DownloadSection({ downloads }: DownloadSectionProps) {
  return (
    <section
      id="downloads"
      className="landing-section border-t border-landing-border/60"
      aria-labelledby="downloads-heading"
    >
      <div className="landing-container">
        <div className="max-w-2xl">
          <h2
            id="downloads-heading"
            className="text-3xl font-bold tracking-tight md:text-4xl"
          >
            Download Plix TV
          </h2>
          <p className="landing-muted mt-4 text-lg">
            Install the desktop host on Windows, then add the phone and TV clients.
            Builds are published to GitHub Releases.
          </p>
        </div>
        <ul className="mt-12 grid gap-6 lg:grid-cols-3">
          {CARDS.map((card) => {
            const entry = downloads[card.key];
            const note = cardNote(card.key, entry);
            const fallback = isFallbackDownload(entry);
            const label = fallback
              ? "View release on GitHub"
              : card.downloadLabel;
            return (
              <li
                key={card.key}
                className="landing-card flex h-full flex-col"
              >
                <div className="flex items-start gap-4">
                  {card.icon}
                  <div>
                    <h3 className="text-lg font-semibold">{card.title}</h3>
                    <p className="text-xs font-medium uppercase tracking-wide text-landing-muted">
                      {card.platform}
                    </p>
                  </div>
                </div>
                <p className="landing-muted mt-4">
                  {entry.version ? `Version ${entry.version}` : "Latest release"}
                </p>
                <div className="mt-3 min-h-[4.5rem] flex-1">
                  {note ? (
                    <p className="text-sm text-landing-muted">{note}</p>
                  ) : null}
                </div>
                <a
                  href={downloadHref(entry)}
                  className="landing-cta mt-4 w-full text-center"
                >
                  {label}
                </a>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}