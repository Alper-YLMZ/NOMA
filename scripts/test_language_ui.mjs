// Optional browser integration test. Start an isolated instance from the built client.
// Requires Playwright and a local Edge installation. Never uses the user's profile.
import { createRequire } from "node:module";
import { spawn } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { once } from "node:events";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const output = process.env.NOMA_UI_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const errors = [];
const data = await mkdtemp(join(tmpdir(), "noma-ui-lang-"));
const python = process.env.NOMA_TEST_PYTHON || "python";
const entry = process.env.NOMA_TEST_ENTRY || join(root, "noma.py");
let browser, proc, url;

async function start() {
  proc = spawn(python, [entry, "--no-browser", "--data-dir", data], {
    cwd: root,
    windowsHide: true,
    stdio: ["ignore", "ignore", "inherit"],
  });
  await once(proc, "spawn");
  for (let i = 0; i < 180; i++) {
    if (proc.exitCode !== null) throw new Error("NOMA exited during startup");
    try {
      const info = JSON.parse(
        await readFile(join(data, "session.json"), "utf8"),
      );
      if (
        info.pid === proc.pid &&
        /^http:\/\/127\.0\.0\.1:\d+\/$/.test(info.url)
      )
        return info.url;
    } catch {}
    await delay(150);
  }
  throw new Error("Local NOMA session did not start");
}
async function stop() {
  if (proc?.pid && proc.exitCode === null) {
    const stopped = once(proc, "exit");
    try {
      const session = await fetch(url);
      const cookie = session.headers.get("set-cookie").split(";")[0];
      await fetch(url + "api/quit", {
        method: "POST",
        headers: { "X-Noma-Client": "1", Cookie: cookie },
        body: "{}",
      });
    } catch {}
    for (let i = 0; i < 40 && proc.exitCode === null; i++) await delay(100);
    if (proc.exitCode === null) proc.kill();
    await stopped;
  }
}
try {
  url = await start();
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const page = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    colorScheme: "light",
    locale: "en-US",
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(7500);
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  const picker = page.locator(".language-picker select");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const status = () =>
    page.evaluate(async () =>
      (
        await fetch("/api/status", { headers: { "X-Noma-Client": "1" } })
      ).json(),
    );
  async function change(choice, active = choice) {
    await picker.selectOption(choice);
    await page.waitForFunction(
      ([expected, active]) => {
        const control = document.querySelector(".language-picker select");
        return (
          control &&
          control.value === expected &&
          !control.disabled &&
          document.documentElement.lang === active
        );
      },
      [choice, active],
    );
    assert.equal((await status()).preferences.language, choice);
  }
  async function check(name) {
    await page.evaluate(() => document.fonts.ready);
    await delay(200);
    const layout = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth - innerWidth,
      lang: document.documentElement.lang,
      clipped: Array.from(
        document.querySelectorAll(
          "button, .language-picker select, .theme-card, .settings-nav span",
        ),
      )
        .filter(
          (el) => el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 3,
        )
        .map((el) => el.textContent.trim().slice(0, 34)),
      french: (
        document.body.innerText.match(
          /.*(?:[éàêœâèùôîçû]|[Cc]apteur|[Pp]rocesseur|[Ff]ichier|[Mm]oteur|[Dd]iscussion|[Tt]empérature|[Dd]isponible|[Ee]ssais|[Aa]ucune?|[Ss]ecteur|[Cc]alibrage).*/g,
        ) || []
      )
        .filter((s) => !s.includes("Français"))
        .slice(0, 12),
    }));
    if (layout.lang === "en" && layout.french.length)
      console.log(name, "verify", layout.french);
    if (layout.clipped.length) console.log(name, "clipping", layout.clipped);
    assert.ok(layout.overflow <= 1, name + " overflow: " + layout.overflow);
    if (output)
      await page.screenshot({
        path: join(output, name + ".png"),
        fullPage: true,
        animations: "disabled",
      });
  }
  await page.goto(url);
  await picker.waitFor();
  const first = await status();
  assert.equal(first.preferences.onboarded, false);
  assert.equal(
    await page.locator("html").getAttribute("lang"),
    first.system_language,
  );
  await page.locator("#profile-name").fill("Alex");
  await page.locator("#profile-context").fill("My text stays unchanged.");
  await page.locator('.theme-card:has(input[value="iris"])').click();
  await change("en");
  assert.equal(await page.locator("#profile-name").inputValue(), "Alex");
  assert.equal(
    await page.locator("#profile-context").inputValue(),
    "My text stays unchanged.",
  );
  assert.equal(
    await page.locator(".theme-card input:checked").inputValue(),
    "iris",
  );
  assert.equal((await status()).preferences.onboarded, false);
  await change("system", first.system_language);
  await change("fr");
  await button("Continuer vers le benchmark").waitFor();
  await page.locator('.theme-card:has(input[value="violet"])').click();
  await change("en");
  await page.reload();
  await button("Continue to benchmark").waitFor();
  assert.equal(
    await page.locator("html").getAttribute("data-ui-language"),
    "en",
  );
  await check("welcome-en");
  await page.setViewportSize({ width: 830, height: 680 });
  await check("welcome-small-en");
  await page.setViewportSize({ width: 1366, height: 768 });
  await button("Continue to benchmark").click();
  await button("Run benchmark").waitFor();
  assert.equal(
    await page.locator(".setup-page").evaluate((el) => el.scrollTop),
    0,
  );
  await check("calibration-en");
  await page.locator(".calibration-selector input").last().check();
  await page.locator(".calibration-selector [role=status] strong").waitFor();
  await check("calibration-full-en");
  await change("fr");
  await button("Lancer le benchmark").waitFor();
  assert.equal(
    await page.locator(".calibration-selector input").last().isChecked(),
    true,
  );
  await check("calibration-fr");
  await change("en");
  await stop();
  url = await start();
  await page.goto(url);
  await button("Run benchmark").waitFor();
  assert.equal((await status()).preferences.language, "en");
  console.log(
    "Language survived service restart, onboarding and calibration controls OK.",
  );

  // Only the profile is simulated. Never download a model in the language test.
  await page.route("**/api/status*", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    json.profile = {
      model: json.recommended,
      backend: "cpu",
      calibrated_at: Date.now() / 1000,
      tokens_per_second: 1,
    };
    json.calibration_update_available = false;
    await route.fulfill({ response, json });
  });
  await page.reload();
  await page.locator(".reasoning-trigger").click();
  await page
    .getByRole("menuitemradio", { name: "Instant", exact: true })
    .waitFor();
  await check("chat-en");
  await page.keyboard.press("Escape");
  const draft = "A private draft stays unchanged.";
  await page.locator(".composer textarea").fill(draft);
  await page.locator(".settings-link").click();
  await picker.waitFor();
  await check("settings-en");
  await change("fr");
  await button("Revenir au chat").waitFor();
  await check("settings-fr");
  await change("en");
  await page.getByPlaceholder("Find a setting").fill("language");
  await button("General").waitFor();
  await page.getByPlaceholder("Find a setting").fill("");
  for (const link of await page.locator(".settings-nav button").all()) {
    const category = (await link.innerText()).trim();
    await link.click();
    await check("settings-" + category.toLowerCase().replace(/\W+/g, "-"));
  }
  await button("Back to chat").click();
  assert.equal(await page.locator(".composer textarea").inputValue(), draft);
  await button("Document editor").click();
  await page.getByText("Writing workspace", { exact: true }).waitFor();
  await check("documents-en");
  await button("Back to chat").click();
  await button("Images").click();
  await page.locator(".images-grid").waitFor();
  await check("images-en");
  await button("Back to chat").click();
  await button("Switch workspace").click();
  await page.getByRole("menuitemradio", { name: "NOMA Studio" }).click();
  await page.locator(".studio-return").waitFor();
  await check("studio-en");
  await page.locator(".studio-return").click();
  assert.equal(await page.locator(".composer textarea").inputValue(), draft);
  assert.deepEqual(errors, []);
  console.log(
    "Chat, settings, writing, images, Studio and draft preservation OK (simulated calibrated profile).",
  );
} finally {
  await browser?.close();
  await stop();
  await rm(data, { recursive: true, force: true });
}
