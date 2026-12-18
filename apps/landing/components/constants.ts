export const GITHUB_REPO_URL = "https://github.com/pountzas/plix_tv";

export type NavLink = {
  href: string;
  label: string;
  external?: true;
};

export const NAV_LINKS: NavLink[] = [
  { href: "#features", label: "Features" },
  { href: "#apps", label: "Apps" },
  { href: "#downloads", label: "Downloads" },
  { href: GITHUB_REPO_URL, label: "GitHub", external: true },
];

export const WINDOWS_FALLBACK_NOTE =
  "The latest Windows release does not include an installer yet. Open the release on GitHub for build notes.";