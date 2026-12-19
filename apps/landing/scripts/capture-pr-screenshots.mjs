// fallow-ignore-file unused-file
/**
 * Captures PR artboard screenshots (default + windows-fallback downloads).
 * Usage (from apps/landing): node scripts/capture-pr-screenshots.mjs
 */
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const here = dirname(fileURLToPath(import.meta.url));
const landingRoot = join(here, "..");
const outDir = join(landingRoot, "docs", "screenshots");

const shots = [
  { name: "desktop-1440-default.png", width: 1440, height: 900, fixture: "" },
  { name: "mobile-390-default.png", width: 390, height: 844, fixture: "" },
  {
    name: "desktop-1440-windows-fallback.png",
    width: 1440,
    height: 900,
    fixture: "windows-fallback",
  },
  {
    name: "mobile-390-windows-fallback.png",
    width: 390,
    height: 844,
    fixture: "windows-fallback",
  },
];

function run(cmd, args, env) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: landingRoot,
      env: { ...process.env, ...env },
      shell: true,
      stdio: "inherit",
    });
    child.on("exit", (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${cmd} exited ${code}`));
    });
  });
}

async function waitForServer(port) {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}/`);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error("server did not start");
}

async function captureSet(fixture) {
  const env = fixture
    ? { LANDING_DOWNLOAD_FIXTURE: fixture }
    : {};
  await run("npm", ["run", "build"], env);
  const port = 3456;
  const server = spawn("npm", ["run", "start", "--", "-p", String(port)], {
    cwd: landingRoot,
    env: { ...process.env, ...env },
    shell: true,
    stdio: "ignore",
  });
  try {
    await waitForServer(port);
    const browser = await chromium.launch();
    for (const shot of shots.filter((s) => s.fixture === fixture)) {
      const page = await browser.newPage({
        viewport: { width: shot.width, height: shot.height },
      });
      await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
      await page.locator("#downloads").scrollIntoViewIfNeeded();
      await page.screenshot({
        path: join(outDir, shot.name),
        fullPage: shot.fixture === "",
      });
      await page.close();
    }
    await browser.close();
  } finally {
    server.kill();
  }
}

await mkdir(outDir, { recursive: true });
await captureSet("");
await captureSet("windows-fallback");
console.log("Screenshots written to", outDir);