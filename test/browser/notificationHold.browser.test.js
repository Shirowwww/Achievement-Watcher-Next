"use strict";

// The duration chosen in Settings, in real preset pages: the popup asks to be closed at that time,
// once its exit has played, whether the preset is quicker or slower on its own.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const {
  launchBrowser,
  closeBrowser,
  skipReason,
} = require("../helpers/chromium");

const appDir = path.join(__dirname, "..", "..", "app");
const { mapLimit } = require(path.join(appDir, "util", "onboardingDetect.js"));
const { holdScript } = require(
  path.join(appDir, "electron", "notificationHold.js"),
);
const sanEngine = require(path.join(appDir, "util", "sanEngine", "index.js"));

const PAGES_AT_ONCE = 6;
const LATE_MS = 900; // A busy test machine draws late; a popup that ignored the duration is seconds off.
const preset = (group, name) => path.join(appDir, "presets", group, name);

function bridge() {
  window.__aw = { exit: 0 };
  const watch = () => {
    for (const animation of document.getAnimations()) {
      if (animation.animationName === "aw_out")
        window.__aw.exit =
          animation.effect.getComputedTiming().progress || window.__aw.exit;
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
  window.api = {
    onNotification: (callback) => (window.__aw.show = callback),
    notificationRenderReady: () => {},
    closeNotificationWindow: () =>
      (window.__aw.closed ??= performance.now() - window.__aw.start),
  };
}

test(
  "a popup stays the chosen time and plays its exit",
  { timeout: 90000 },
  async (t) => {
    const { browser, userDataDir, failures } = await launchBrowser([
      "--allow-file-access-from-files",
    ]);
    if (!browser) return t.skip(skipReason(failures));
    const san = fs.mkdtempSync(path.join(os.tmpdir(), "aw-hold-"));
    t.after(async () => {
      await closeBrowser(browser, userDataDir);
      fs.rmSync(san, { recursive: true, force: true });
    });
    const look = {
      preset: "default",
      displaytime: 3,
      elems: ["unlockmsg", "title", "desc"],
    };
    sanEngine.writePresetFiles(
      san,
      {
        label: "Theme",
        types: { main: look, semi: look, rare: look, plat: look },
      },
      { name: "Theme" },
    );

    const jobs = [];
    for (const chosen of [2000, 8000]) {
      jobs.push({ dir: preset("Default Presets", "Slim"), chosen, exit: true });
      jobs.push({
        dir: preset("Default Presets", "AW Next"),
        chosen,
        exit: true,
      });
      jobs.push({ dir: preset("Users Presets", "Onyx"), chosen });
      jobs.push({ dir: preset("Users Presets", "Xbox Series"), chosen });
      jobs.push({ dir: san, chosen, text: "#title" });
    }
    await mapLimit(jobs, PAGES_AT_ONCE, async ({ dir, chosen, exit, text }) => {
      const context = await browser.createBrowserContext();
      try {
        const page = await context.newPage();
        await page.evaluateOnNewDocument(bridge);
        await page.goto(pathToFileURL(path.join(dir, "index.html")).href, {
          waitUntil: "load",
        });
        await page.evaluate(holdScript(chosen));
        await page.evaluate(() => {
          window.__aw.start = performance.now();
          window.__aw.show({
            displayName: "First Blood",
            description: "Win a match",
            scale: 1,
            notificationType: "achievement",
          });
        });
        if (text && chosen > 5000) {
          await page.waitForFunction(
            (at) => performance.now() - window.__aw.start > at,
            {},
            chosen - 3000,
          );
          const opacity = await page.evaluate((sel) => {
            let shown = 1;
            for (
              let el = document.querySelector(sel);
              el;
              el = el.parentElement
            )
              shown *= Number(getComputedStyle(el).opacity);
            return shown;
          }, text);
          assert.ok(
            opacity > 0.9,
            `the card is held once its text is gone (${opacity})`,
          );
        }
        await page.waitForFunction(() => window.__aw.closed > 0, {
          timeout: chosen + 9000,
        });
        const seen = await page.evaluate(() => ({
          closed: window.__aw.closed,
          exit: window.__aw.exit,
        }));
        const where = `${path.basename(dir)} at ${chosen} ms`;
        assert.ok(
          seen.closed > chosen - 300 && seen.closed < chosen + LATE_MS,
          `${where}: closed at ${Math.round(seen.closed)}`,
        );
        if (exit)
          assert.ok(
            seen.exit > 0.5,
            `${where}: the exit was cut at ${seen.exit}`,
          );
      } finally {
        await context.close().catch(() => {});
      }
    });
  },
);
