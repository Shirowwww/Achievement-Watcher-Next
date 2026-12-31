"use strict";

// The duration chosen in Settings, in real preset pages: the popup asks to be closed at that time,
// once its exit has played, whether the preset is quicker or slower on its own.

const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { pathToFileURL } = require("node:url");
const { sharedBrowser } = require("../helpers/chromium");

const inContext = sharedBrowser(["--allow-file-access-from-files"]);

const appDir = path.join(__dirname, "..", "..", "app");
const { holdScript } = require(
  path.join(appDir, "electron", "notificationHold.js"),
);
const sanEngine = require(path.join(appDir, "util", "sanEngine", "index.js"));

const LATE_MS = 900; // A busy test machine draws late; a popup that ignored the duration is seconds off.

// A stalled machine can be seconds late once. A popup that ignores its duration is late every time.
async function playUntilOnTime(play, chosen) {
  let seen;
  for (let tries = 0; tries < 3; tries++) {
    seen = await play();
    if (seen.closed < chosen + LATE_MS) break;
  }
  return seen;
}
const preset = (group, name) => path.join(appDir, "presets", group, name);

// The exit can last a tenth of a second, too short to count on a busy machine drawing a frame of it.
// So it is worked out when the card closes: the time it ran, less its pauses, at the speed it was given.
function bridge() {
  window.__aw = { pausedMs: 0 };
  const { pause, play } = Animation.prototype;
  Animation.prototype.pause = function () {
    if (this === window.__aw.out) window.__aw.pausedAt ??= performance.now();
    return pause.call(this);
  };
  Animation.prototype.play = function () {
    if (this === window.__aw.out && window.__aw.pausedAt != null) {
      window.__aw.pausedMs += performance.now() - window.__aw.pausedAt;
      window.__aw.pausedAt = null;
    }
    return play.call(this);
  };
  const exitPlayed = (closed) => {
    const out = window.__aw.out;
    if (!out) return 0;
    const { delay, duration } = out.effect.getTiming();
    return ((closed - window.__aw.pausedMs) * out.playbackRate - delay) / duration;
  };
  window.api = {
    onNotification: (callback) => (window.__aw.show = callback),
    notificationRenderReady: () => {},
    closeNotificationWindow: () => {
      if (window.__aw.closed) return;
      window.__aw.closed = performance.now() - window.__aw.start;
      window.__aw.exit = exitPlayed(window.__aw.closed);
    },
  };
}

test(
  "a popup stays the chosen time and plays its exit",
  { timeout: 120000 },
  (t) => inContext(t, async (first) => {
    const browser = first.browser();
    const san = fs.mkdtempSync(path.join(os.tmpdir(), "aw-hold-"));
    t.after(() => fs.rmSync(san, { recursive: true, force: true }));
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
    const play = async ({ dir, chosen, text }) => {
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
          window.__aw.out = document.getAnimations().find((a) => a.animationName === "aw_out");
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
        return await page.evaluate(() => ({
          closed: window.__aw.closed,
          exit: window.__aw.exit,
        }));
      } finally {
        await context.close().catch(() => {});
      }
    };
    // All at once: they spend their time waiting for their card, not working.
    await Promise.all(jobs.map(async (job) => {
      const { dir, chosen, exit } = job;
      const seen = await playUntilOnTime(() => play(job), chosen);
      const where = `${path.basename(dir)} at ${chosen} ms`;
      assert.ok(
        seen.closed > chosen - 300 && seen.closed < chosen + LATE_MS,
        `${where}: closed at ${Math.round(seen.closed)}`,
      );
      if (exit)
        assert.ok(seen.exit > 0.5, `${where}: the exit was cut at ${seen.exit}`);
    }));
  }),
);

test("a card that states its time after its first frame still stays the chosen time", { timeout: 60000 }, (t) => inContext(t, async (context) => {
  // A slow machine draws an imported theme over several frames: the engine's 10 s, then the theme's 3 s.
  const play = async () => {
    const page = await context.newPage();
    await page.setContent(
      "<style>:root{--displaytime:10s}@keyframes card{to{top:1px}}.on{animation:card var(--displaytime) forwards}</style><body></body>",
    );
    await page.evaluate(holdScript(2000));
    const closed = await page.evaluate(
      () =>
        new Promise((resolve) => {
          const start = performance.now();
          document.body.addEventListener("animationend", () => resolve(performance.now() - start));
          document.body.className = "on";
          const set = () => (performance.now() - start < 200 ? requestAnimationFrame(set) : document.documentElement.style.setProperty("--displaytime", "3s"));
          set();
        }),
    );
    return { closed };
  };
  const { closed } = await playUntilOnTime(play, 2000);
  assert.ok(closed > 1700 && closed < 2000 + LATE_MS, `closed at ${Math.round(closed)}`);
}));

test("an endless glow keeps breathing while the card is held longer", { timeout: 60000 }, (t) => inContext(t, async (context) => {
  const page = await context.newPage();
  await page.setContent(
    '<meta name="duration" content="1000"><style>@keyframes glow{50%{outline-offset:9px}}@keyframes card{to{top:1px}}.on{animation:card 1s forwards,glow 400ms infinite}</style><body></body>',
  );
  await page.evaluate(holdScript(5000));
  const states = await page.evaluate(
    () =>
      new Promise((resolve) => {
        document.body.className = "on";
        const [card, glow] = document.body.getAnimations();
        // Asked until the hold has begun: a busy machine reaches it late.
        const look = () => (card.playState === "paused" ? resolve([card.playState, glow.playState]) : requestAnimationFrame(look));
        look();
      }),
  );
  assert.deepEqual(states, ["paused", "running"]);
}));
