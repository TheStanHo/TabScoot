import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = "https://tabscoot.test/";
const store = "https://chromewebstore.google.com/detail/tab-scoot/dogcmijabanficaningapbahnikikemm";
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => browser?.close());

async function visit(t, width = 1280, colorScheme = "light") {
  const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme, reducedMotion: "reduce" });
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (!response.ok()) errors.push(response.url()); });
  // Serve the checkout at an isolated origin. Never contact the live site or store.
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    const file = url.pathname.slice(1) || "index.html";
    if (url.origin + "/" !== base || !/^(assets\/[\w./-]+|[\w.-]+)$/.test(file)) {
      errors.push(url.href);
      return route.abort();
    }
    try {
      await route.fulfill({ path: file });
    } catch {
      errors.push(file);
      await route.abort();
    }
  });
  t.after(async () => {
    await page.close();
    assert.deepEqual(errors, []);
  });
  await page.goto(base);
  return page;
}

for (const width of [320, 390, 821, 1280]) {
  test("Release notes, keyboard help, privacy and installation links at " + width + "px", async t => {
    const page = await visit(t, width);
    assert.match(await page.title(), /save, search and restore/i);
    assert.match(await page.locator("#updates").innerText(), /1\.2\.0/);
    if (width > 820) {
      await page.getByRole("link", { name: "What’s new" }).click();
      assert.equal(page.url(), base + "#updates");
      assert(await page.locator("header").evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await page.locator("summary").press("Enter");
    assert.match(await page.locator("details").innerText(), /Ctrl.*Shift.*K/);
    for (const path of ["", "privacy.html"]) {
      if (path) {
        await page.locator(".privacy a").click();
        await page.waitForURL(base + path);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const links = await page.locator("a.cta").evaluateAll(els => els.map(a => a.href));
      assert.deepEqual(links, Array(path ? 1 : 3).fill(store));
    }
    assert.match(await page.locator("article").innerText(), /30 seconds/);
    const restoration = page.locator("article p").filter({ hasText: "Restoring tabs across windows" });
    assert(await restoration.isVisible(), "Missing multi-window restoration disclosure");
    const disclosure = await restoration.innerText();
    assert.match(disclosure, /1\.2\.0/);
    assert.match(disclosure, /original window identifier in chrome\.storage\.session/);
    assert.match(disclosure, /return to their original window/);
    assert.match(disclosure, /restarting Chrome clears the identifier but keeps your set-aside tabs/i);
    assert.match(disclosure, /window has closed or Chrome has restarted, .*window where you choose Restore/);
    const storage = page.getByRole("row").filter({ has: page.getByText("storage", { exact: true }) });
    assert.match(await storage.innerText(), /temporary window identifiers and Undo data/);
    if (width > 820) {
      await page.getByRole("link", { name: "What’s new" }).click();
      await page.waitForURL(base + "#updates");
    }
  });
}

test("Demo restores the deleted session before reopening its tabs", async t => {
  const p = await visit(t, 390);
  await p.clock.install();
  const act = p.locator("#sample-action");
  assert.equal(await p.locator(".tab").first().evaluate(el => getComputedStyle(el).transitionDuration), "0s");
  await act.press("Enter");
  await p.locator("#sample-delete").press("Space");
  assert.equal(await act.innerText(), "Undo");
  assert(await act.evaluate(el => el === document.activeElement));
  await p.clock.fastForward(29000);
  await act.press("Enter");
  assert.equal(await act.innerText(), "Restore 6 tabs");
  assert.equal(await p.locator(".tidy").count(), 1);
  await act.click();
  await p.clock.fastForward(31000);
  assert.equal(await p.locator(".tidy").count(), 0);
  assert.equal(await act.innerText(), "Set aside 6 tabs");
});

test("Expired Undo offers a fresh demo", async t => {
  const p = await visit(t);
  await p.clock.install();
  const act = p.locator("#sample-action");
  await act.click();
  await p.locator("#sample-delete").click();
  await p.clock.fastForward(30001);
  assert.equal(await act.innerText(), "Restart demo");
  await act.click();
  assert.match(await p.locator(".mini [role=status]").innerText(), /7 tabs open/);
  assert(await p.locator("#sample-delete").isHidden());
});

test("All twelve tour previews load with matching descriptions and independent theme controls", async t => {
  const p = await visit(t, 390, "dark");
  const shot = p.locator(".shot");
  const screens = ["popup", "history", "groups", "search", "closed", "settings"];
  const topic = { popup: "audio", history: "30 seconds", groups: "Rename", search: "yesterday",
    closed: "recently closed", settings: "duplicates" };
  assert.equal(await p.locator("[data-screen]").count(), screens.length);
  for (const name of screens) {
    const button = p.locator('[data-screen="' + name + '"]');
    await button.press("Enter");
    assert.equal(await button.getAttribute("aria-pressed"), "true");
    assert.equal(await p.locator(".steps p:visible").count(), 1);
    assert((await p.locator(".steps p:visible").innerText()).includes(topic[name]));
    for (const theme of ["light", "dark"]) {
      await p.locator('[data-theme="' + theme + '"]').click();
      assert.equal(await shot.getAttribute("src"), "assets/tour/" + name + "-" + theme + ".png?v=1.2.0");
      assert((await shot.getAttribute("alt")).includes(await button.locator("span").innerText()));
      assert.deepEqual(await shot.evaluate(async img => {
        await img.decode();
        return [img.naturalWidth, img.naturalHeight];
      }), [768, 1104]);
      assert(await p.locator("html").evaluate(el => el.classList.contains("night")));
    }
  }
});

test("The demo and theme switch work without local storage", async t => {
  const page = await visit(t);
  await page.addInitScript(() => {
    Object.defineProperty(window, "localStorage", { get() { throw new Error("Storage blocked"); } });
  });
  await page.reload();
  await page.locator("#mode").click();
  await page.locator("html.night").waitFor();
  await page.locator("#sample-action").click();
  assert.equal(await page.locator("#sample-action").innerText(), "Restore 6 tabs");
});

test("Theme follows system changes until manually set and persists on privacy page", async t => {
  const page = await visit(t);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.locator("html.night").waitFor();
  await page.locator("#mode").click();
  await page.locator(".privacy a").click();
  await page.waitForURL(base + "privacy.html");
  assert.equal(await page.locator("#mode").getAttribute("aria-label"), "Switch to dark mode");
  assert.equal(await page.evaluate(() => localStorage.getItem("tabscoot-theme")), "light");
});
