import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { readFile, readdir } from "node:fs/promises";

const base = "https://tabscoot.test/";
const homeTitle = "Tab Scoot – Free Chrome Tab Manager & Session Saver";
const guide = "guides/how-to-save-chrome-tabs/";
const searchGuide = "guides/how-to-search-open-tabs-in-chrome/";
const groupsGuide = "guides/how-to-reopen-saved-tab-groups-in-chrome/";
const support = "support/";
const cards = new Map([["", "home"], [guide, "guide"], [searchGuide, "search"], [groupsGuide, "groups"], [support, "support"], ["privacy.html", "privacy"]]);
const pages = new Map([
  ["", /Chrome tab manager/i],
  [support, /Tab Scoot Help & FAQ/i],
  ["privacy.html", /privacy policy/i],
  [groupsGuide, /how to reopen saved tab groups in Chrome/i],
  [searchGuide, /how to search open tabs in Chrome/i],
  [guide, /how to save Chrome tabs for later/i],
]);
const pageFile = path => !path || path.endsWith("/") ? path + "index.html" : path;
const store = "https://chromewebstore.google.com/detail/tab-scoot/dogcmijabanficaningapbahnikikemm";
const campaigns = new Map([
  ["", "homepage"],
  [guide, "save_tabs_guide"],
  [searchGuide, "search_tabs_guide"],
  [groupsGuide, "reopen_groups_guide"],
]);
function storeLink(path) {
  if ([support, "privacy.html"].includes(path)) return store;
  assert(campaigns.has(path), "Missing campaign for " + path);
  return store + "?utm_source=tabscoot&utm_medium=website&utm_campaign=" + campaigns.get(path);
}
let browser;
before(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
});
after(async () => browser?.close());

async function visit(t, width = 1280, colorScheme = "light", javaScriptEnabled = true) {
  const page = await browser.newPage({ viewport: { width, height: 850 }, colorScheme, reducedMotion: "reduce", javaScriptEnabled });
  const errors = [];
  page.setDefaultTimeout(8000);
  page.on("pageerror", error => errors.push(error.message));
  page.on("response", response => { if (!response.ok()) errors.push(response.url()); });
  // Serve the checkout at an isolated origin. Never contact the live site or store.
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    const file = pageFile(url.pathname.slice(1));
    if (url.origin + "/" !== base || !/^((assets|guides|support)\/[\w./-]+|[\w.-]+)$/.test(file)) {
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

const origin = "https://tabscoot.stanho.dev/";

test("Crawler instructions and sitemap cover every public HTML page once", async t => {
  assert.equal((await readFile("CNAME", "utf8")).trim(), new URL(origin).hostname);
  const robots = (await readFile("robots.txt", "utf8")).trim().replaceAll("\r", "");
  assert.equal(robots, "User-agent: *\nAllow: /\n\nSitemap: " + origin + "sitemap.xml");
  const page = await visit(t);
  const xml = await readFile("sitemap.xml", "utf8");
  const urls = await page.evaluate(source => {
    const doc = new DOMParser().parseFromString(source, "application/xml");
    if (doc.documentElement.namespaceURI !== "http://www.sitemaps.org/schemas/sitemap/0.9") return [];
    return Array.from(doc.querySelectorAll("urlset > url > loc"), el => el.textContent);
  }, xml);
  const files = (await readdir(".")).filter(name => name.endsWith(".html"));
  for (const directory of ["guides", "support"]) {
    const entries = await readdir(directory, { recursive: true });
    files.push(...entries.filter(name => name.endsWith(".html")).map(name => directory + "/" + name.replaceAll("\\", "/")));
  }
  assert.deepEqual(files.sort(), [...pages.keys()].map(pageFile).sort());
  assert.deepEqual(urls.sort(), [...pages.keys()].map(path => origin + path).sort());
});

test("Social cards keep their brand, rider and headline in square and wide centre crops", async t => {
  const page = await visit(t);
  for (const id of cards.values()) {
    const file = "assets/promo/social-" + id + ".png";
    const bytes = await readFile(file);
    assert(bytes.length < 250_000, file + " exceeds the preview size budget");
    const stats = await page.evaluate(async url => {
      const img = new Image();
      img.src = url;
      await img.decode();
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0);
      // Count the cream and mint lettering and orange rider in the actual PNG.
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      const counts = [0, 0, 0];
      let clipped = 0;
      for (let i = 0; i < data.length; i += 4) {
        const x = (i / 4) % canvas.width;
        const y = Math.floor(i / 4 / canvas.width);
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const mark = y < 120 && r > 240 && g > 240 && b > 220;
        const rider = y >= 120 && y < 390 && r > 245 && g < 155 && b < 90;
        const copy = y >= 390 && g > 220 && b > 165 && (r > 230 || (r < 135 && g < 240));
        if (!mark && !rider && !copy) continue;
        counts[mark ? 0 : rider ? 1 : 2]++;
        // Intersection of the 1:1 and 2:1 crops, with room for padding.
        if (x < 305 || x >= 895 || y < 35 || y >= 595) clipped++;
      }
      return { width: canvas.width, height: canvas.height, counts, clipped };
    }, base + file);
    assert.deepEqual([stats.width, stats.height], [1200, 630]);
    assert(stats.counts.every(n => n > 1000), file + " is missing artwork or lettering");
    assert.equal(stats.clipped, 0, file + " loses content when cropped");
  }
});

test("Search snippets keep the homepage introduction and omit action labels without JavaScript", async t => {
  const page = await visit(t, 390, "light", false);
  assert.equal(await page.title(), homeTitle);
  assert.equal(await page.locator(".intro .links a").count(), 2);
  assert.match(await page.locator(".intro .links").textContent(), /Add to Chrome\s+Watch video/);
  for (const path of pages.keys()) {
    if (path) await page.goto(base + path);
    const eligible = await page.locator("body").evaluate(body => {
      const copy = body.cloneNode(true);
      copy.querySelectorAll("div[data-nosnippet], span[data-nosnippet], section[data-nosnippet]")
        .forEach(node => node.remove());
      return copy.textContent;
    });
    assert.doesNotMatch(eligible, /Add to Chrome|Watch video|Try the interactive demo/i);
    if (!path) assert.match(eligible, /Tab Scoot is a free Chrome tab manager/);
  }
});

test("Every page declares the same high-resolution mascot favicon", async t => {
  const page = await visit(t);
  for (const path of pages.keys()) {
    if (path) await page.goto(base + path);
    const icon = page.locator('link[rel="icon"][type="image/png"][sizes="128x128"]');
    assert.equal(await icon.getAttribute("href"), "/assets/promo/icon128.png");
    assert.deepEqual(await icon.evaluate(async link => {
      const image = new Image();
      image.src = link.href;
      await image.decode();
      return [image.naturalWidth, image.naturalHeight];
    }), [128, 128]);
  }
});

test("Public HTML exposes search metadata, working anchors and install links without JavaScript", async t => {
  const page = await visit(t, 390, "light", false);
  const descriptions = new Set();
  for (const [path, title] of pages) {
    if (path) await page.goto(base + path);
    const head = page.locator("head");
    const meta = key => head.locator(`meta[name="${key}"],meta[property="${key}"]`).getAttribute("content");
    assert.equal(await head.locator('link[rel="canonical"]').getAttribute("href", { timeout: 1000 }), origin + path);
    assert.equal(await meta("og:url"), origin + path);
    assert.equal(await meta("og:site_name"), "Tab Scoot");
    assert.equal(await meta("twitter:card"), "summary_large_image");
    const description = await meta("description");
    assert(description.trim());
    descriptions.add(description);
    assert((await meta("og:description")).trim());
    assert.match(await page.title(), title);
    assert.match(await meta("og:title"), /Tab Scoot/);
    const image = new URL(await meta("og:image"));
    assert.equal(image.href, origin + "assets/promo/social-" +
      cards.get(path) + ".png");
    assert.equal(await meta("og:image:type"), "image/png");
    for (const key of ["title", "description", "image", "image:alt"]) {
      const field = head.locator(`meta[name="twitter:${key}"]`);
      assert.equal(await field.count(), 1, path + " twitter:" + key);
      assert.equal(await field.getAttribute("content"), await meta("og:" + key));
    }
    assert.equal(image.origin + "/", origin);
    const png = await readFile("." + image.pathname);
    assert.equal(png.readUInt32BE(16), Number(await meta("og:image:width")));
    assert.equal(png.readUInt32BE(20), Number(await meta("og:image:height")));
    assert(await meta("og:image:alt"));
    assert.equal(await page.locator("h1").count(), 1);
    assert.equal(await head.locator('meta[name="robots"][content*="noindex" i]').count(), 0);
    const links = await page.locator("a").evaluateAll(els => els.map(a => a.href));
    const help = page.locator('footer a[href="/support/"]');
    assert.equal(await help.innerText(), "Help & FAQ");
    assert(await help.isVisible());
    const storeLinks = links.filter(url => url.startsWith("https://chromewebstore.google.com/"));
    assert.deepEqual(storeLinks, Array(path ? 1 : 3).fill(storeLink(path)));
    assert.deepEqual(links.filter(url => url.includes("utm_")), campaigns.has(path) ? storeLinks : []);
    for (const href of links.filter(url => url.startsWith(base))) {
      const { pathname, hash } = new URL(href);
      if (pathname === "/assets/video/tab-scoot.mp4") {
        assert((await readFile(pathname.slice(1))).length > 0);
        continue;
      }
      assert(pages.has(pathname.slice(1)), href);
      if (hash) {
        const target = pageFile(pathname.slice(1));
        assert((await readFile(target, "utf8")).includes('id="' + hash.slice(1) + '"'), href);
      }
    }
    if (!path) {
      assert(links.includes(base + guide));
      assert.match(await page.locator("#demo h2").innerText(), /set tabs aside in Chrome/i);
      assert.match(await page.locator(".intro .lead").innerText(), /Chrome tab manager/i);
      const schema = JSON.parse(await head.locator('script[type="application/ld+json"]').textContent());
      assert.equal(schema["@context"], "https://schema.org");
      assert.equal(schema["@type"], "WebSite");
      assert.equal(schema.name, "Tab Scoot");
      assert.equal(schema.alternateName, "TabScoot");
      assert.equal(schema.url, origin);
    }
  }
  assert.equal(descriptions.size, pages.size);
});

test("Support follows What's new in the primary navigation on every page", async t => {
  const page = await visit(t, 821, "light", false);
  for (const path of pages.keys()) {
    await page.goto(base + path);
    const nav = page.locator('header nav[aria-label="Primary"]');
    const links = nav.locator("a:not(.cta)");
    assert.deepEqual(await links.allTextContents(), ["Demo", "Features", "What’s new", "Support", "Privacy"], path);
    const help = nav.getByRole("link", { name: "Support", exact: true });
    assert.equal(await help.getAttribute("href"), "/support/");
    assert.equal(await help.getAttribute("aria-current"), path === support ? "page" : null);
    await links.nth(2).press("Tab");
    assert(await help.evaluate(a => a === document.activeElement));
    await help.press("Tab");
    assert(await links.last().evaluate(a => a === document.activeElement));
    const brand = await page.locator("header .brand").boundingBox();
    assert(brand.x + brand.width + 8 <= (await nav.boundingBox()).x, path);
    assert(await links.evaluateAll(items => items.every(a => a.getClientRects().length && a.offsetHeight <= 28)), path);
    await page.setViewportSize({ width: 820, height: 850 });
    assert(await nav.locator('a[href="/support/"]').isHidden());
    assert(await page.locator('footer a[href="/support/"]').isVisible());
    await page.setViewportSize({ width: 821, height: 850 });
  }
});

test("Support answers and contact work without JavaScript", async t => {
  const page = await visit(t, 320, "light", false);
  await page.locator('footer a[href="/support/"]').click();
  await page.waitForURL(base + support);
  const questions = page.locator("main details");
  assert.equal(await questions.count(), 10);
  for (const item of await questions.all()) {
    const summary = item.locator("summary");
    assert(await summary.innerText());
    assert(!(await item.locator("p").first().isVisible()));
    await summary.press("Enter");
    assert(await item.locator("p").first().isVisible());
  }
  const text = (await page.locator("main").innerText()).replace(/\s+/g, " ");
  for (const phrase of ["Sessions → History", "Keep tabs playing audio open", "Edit shortcuts",
    "chrome://extensions/shortcuts", "original Chrome window", "Skip Duplicates", "30 seconds",
    "unsaved edits", "every five minutes", "Incognito", "Uninstalling", "Leave out private tab titles"]) {
    assert(text.includes(phrase), phrase);
  }
  for (const path of [guide, searchGuide, groupsGuide, "privacy.html", "#demo"]) {
    assert(await page.locator('main a[href="/' + path + '"]').isVisible(), path);
  }
  assert.equal(await page.locator("#contact a").getAttribute("href"),
    "mailto:hello@stanho.dev?subject=Tab%20Scoot%20support");
  assert.equal(await page.locator("form, iframe").count(), 0);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
});

for (const width of [320, 390, 821, 1280]) {
  test("Navigate Help & FAQ with a keyboard at " + width + "px", async t => {
    const page = await visit(t, width);
    const entry = width <= 820 ? "footer" : "header";
    await page.locator(entry + ' a[href="/support/"]').press("Enter");
    await page.waitForURL(base + support);
    await page.locator("#mode").click();
    await page.locator("html.night").waitFor();
    for (const id of ["start", "restore", "settings", "contact"]) {
      await page.locator('.topics a[href="#' + id + '"]').press("Enter");
      await page.waitForURL(base + support + "#" + id);
      await page.keyboard.press("Tab");
      if (id === "contact") {
        assert(await page.locator("#contact a:focus").evaluate(el => el.offsetHeight >= 44));
        continue;
      }
      const summary = page.locator("#" + id + " + details summary");
      assert(await summary.evaluate(el => el === document.activeElement &&
        getComputedStyle(el).outlineStyle !== "none" && el.offsetHeight >= 44));
      await page.keyboard.press("Space");
      assert(await summary.evaluate(el => el.parentElement.open));
      await page.keyboard.press("Enter");
      assert(await summary.evaluate(el => !el.parentElement.open));
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator(".back").click();
    await page.waitForURL(base);
    await page.locator("html.night").waitFor();
  });


  test("Reopen Chrome and Tab Scoot groups at " + width + "px", async t => {
    const page = await visit(t, width);
    const link = page.locator('#features a[href="/' + groupsGuide + '"]');
    assert(await link.isVisible());
    await link.press("Enter");
    await page.waitForURL(base + groupsGuide);
    const article = page.locator("article");
    const copy = (await article.innerText()).replace(/\s+/g, " ");
    for (const phrase of ["How to reopen saved tab groups in Chrome", "Ctrl + Shift + B", "Command + Shift + B",
      "Show tab groups in bookmarks bar", "Close group", "Ungroup", "Delete group",
      "doesn’t import groups", "Open All opens three new tabs", "Skip Duplicates opens just",
      "Focus Existing opens those same two pages", "exact web addresses in the current window"]) {
      assert(copy.includes(phrase), phrase);
    }
    for (const id of ["chrome", "missing", "scoot"]) {
      await article.locator('.choices a[href="#' + id + '"]').press("Enter");
      await page.waitForURL(base + groupsGuide + "#" + id);
    }
    const images = article.locator("figure img");
    assert.equal(await images.count(), 3);
    for (const [i, file] of ["chrome-group-settings", "product-launch-group", "group-restore-options"].entries()) {
      const img = images.nth(i);
      await img.scrollIntoViewIfNeeded();
      assert.equal(await img.getAttribute("src"), "/assets/guides/" + file + ".png");
      assert(await img.evaluate(async el => {
        await el.decode();
        const rect = el.getBoundingClientRect();
        return rect.width > 0 && rect.left >= 0 && rect.right <= innerWidth &&
          el.naturalWidth === Number(el.getAttribute("width")) &&
          el.naturalHeight === Number(el.getAttribute("height")) &&
          el.alt.trim() && !!el.closest("figure").querySelector("figcaption")?.textContent.trim();
      }), file);
    }
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.locator("#mode").click();
    await page.locator("html.night").waitFor();
    await article.locator('a[href="/' + guide + '#groups"]').click();
    await page.waitForURL(base + guide + "#groups");
    await page.locator('article a[href="/' + groupsGuide + '"]').click();
    await page.waitForURL(base + groupsGuide);
    await article.locator('a[href="/' + searchGuide + '"]').click();
    await page.waitForURL(base + searchGuide);
    await page.locator('article a[href="/' + groupsGuide + '#duplicates"]').click();
    await page.waitForURL(base + groupsGuide + "#duplicates");
    await page.locator("html.night").waitFor();
  });

  test("Find open, closed and saved tabs from the search guide at " + width + "px", async t => {
    const page = await visit(t, width);
    await page.locator('#features a[href="/' + searchGuide + '"]').press("Enter");
    await page.waitForURL(base + searchGuide);
    const article = page.locator("article");
    const copy = (await article.innerText()).replaceAll("\u00a0", " ");
    for (const phrase of ["Ctrl + Shift + A", "Command + Shift + A", "@tabs", "Ctrl + Shift + T",
      "Command + Shift + T", "current window", "Switch to tab", "Open group", "Restore", "yesterday",
      "Ctrl + Shift + K", "Command + Shift + K"]) {
      assert(copy.includes(phrase), phrase);
    }
    for (const id of ["open", "closed", "saved"]) {
      await article.locator('.choices a[href="#' + id + '"]').press("Enter");
      await page.waitForURL(base + searchGuide + "#" + id);
    }
    const captures = article.locator("figure img");
    assert.equal(await captures.count(), 2);
    for (const [i, name] of ["chrome-tab-search", "tab-scoot-search"].entries()) {
      const img = captures.nth(i);
      assert.equal(await img.getAttribute("src"), "/assets/guides/" + name + ".png");
      await img.scrollIntoViewIfNeeded();
      assert(await img.evaluate(async el => {
        await el.decode();
        return el.naturalWidth === Number(el.getAttribute("width")) &&
          el.naturalHeight === Number(el.getAttribute("height")) &&
          el.alt.includes("Project") && el.nextElementSibling.textContent.trim().length > 0;
      }));
    }
    await page.locator("#mode").click();
    await page.locator("html.night").waitFor();
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await article.locator('a[href="/' + guide + '"]').click();
    await page.waitForURL(base + guide);
    await page.locator('article a[href="/' + searchGuide + '"]').click();
    await page.waitForURL(base + searchGuide);
    await page.locator("html.night").waitFor();
  });

  test("Read the saving guide and return to the working demo at " + width + "px", async t => {
    const page = await visit(t, width);
    const link = page.locator('#demo a[href="/' + guide + '"]');
    assert.equal(await link.count(), 1);
    await link.press("Enter");
    await page.waitForURL(base + guide);
    const article = page.locator("article");
    const copy = await article.innerText();
    for (const phrase of ["Ctrl + Shift + D", "Command + Shift + D", "tab group", "Save as group", "History", "restart"]) {
      assert(copy.includes(phrase), phrase);
    }
    assert.equal(await page.locator("a.cta").getAttribute("href"), storeLink(guide));
    await page.locator("#mode").click();
    await page.locator("html.night").waitFor();
    const preview = article.locator("figure img");
    await preview.scrollIntoViewIfNeeded();
    await page.waitForFunction(() => {
      const img = document.querySelector("article figure img");
      return img.complete && img.naturalWidth > 0;
    });
    assert(await preview.evaluate(img =>
      img.naturalWidth === Number(img.getAttribute("width")) &&
      img.naturalHeight === Number(img.getAttribute("height"))));
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await article.locator('a[href="/#demo"]').click();
    await page.waitForURL(base + "#demo");
    await page.locator("#sample-action").click();
    assert.equal(await page.locator("#sample-action").innerText(), "Restore 6 tabs");
  });
}

for (const width of [320, 390, 821, 1280]) {
  test("Release notes, keyboard help, privacy and installation links at " + width + "px", async t => {
    const page = await visit(t, width);
    assert.equal(await page.title(), homeTitle);
    assert.match(await page.locator("#updates").innerText(), /1\.3\.0.*Pin favourite groups.*seven accent colours/s);
    if (width > 820) {
      await page.getByRole("link", { name: "What’s new" }).click();
      assert.equal(page.url(), base + "#updates");
      assert(await page.locator("header").evaluate(el => el.scrollWidth <= el.clientWidth));
    }
    await page.locator("#updates summary").press("Enter");
    assert.match(await page.locator("#updates details").innerText(), /Ctrl.*Shift.*K/);
    for (const path of ["", "privacy.html"]) {
      if (path) {
        await page.locator(".privacy a").click();
        await page.waitForURL(base + path);
      }
      assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
      const links = await page.locator("a.cta").evaluateAll(els => els.map(a => a.href));
      assert.deepEqual(links, Array(path ? 1 : 3).fill(storeLink(path)));
    }
    assert.match(await page.locator("article").innerText(), /30 seconds/);
    const restoration = page.locator("article p").filter({ hasText: "Restoring tabs across windows" });
    assert(await restoration.isVisible(), "Missing multi-window restoration disclosure");
    const disclosure = await restoration.innerText();
    assert.match(disclosure, /1\.2\.0/);
    assert.match(await page.locator('article').innerText(), /1\.3\.0.*saved groups you pin.*accent colour/s);
    assert.match(disclosure, /original window identifier in chrome\.storage\.session/);
    assert.match(disclosure, /return to their original window/);
    assert.match(disclosure, /restarting Chrome clears the identifier but keeps your set-aside tabs/i);
    assert.match(disclosure, /window has closed or Chrome has restarted, .*window where you choose Restore/);
    const storage = page.getByRole("row").filter({ has: page.getByText("storage", { exact: true }) });
    assert.match(await storage.innerText(), /temporary window identifiers and Undo data/);
    const frames = page.locator("article p").filter({ hasText: "Embedded frames" });
    assert(await frames.isVisible(), "Missing embedded frame disclosure");
    const frameText = await frames.innerText();
    assert.match(frameText, /1\.2\.1/);
    assert.match(frameText, /supported embedded frames/i);
    assert.match(frameText, /sends Tab Scoot only a request to open search/i);
    assert.match(frameText, /main page displays the search box and results/i);
    const search = page.locator("article p").filter({ hasText: "Search and shortcuts" });
    assert.match(await search.innerText(), /does not save search queries, log keystrokes or collect page text, images or form contents/);
    const siteAccess = page.getByRole("row").filter({ hasText: "Site access on" });
    assert.match(await siteAccess.innerText(), /shortcut.*embedded frames.*main page/i);
    if (width > 820) {
      await page.getByRole("link", { name: "What’s new" }).click();
      await page.waitForURL(base + "#updates");
    }
  });
}

for (const width of [320, 1280]) {
  test("Self-hosted film plays on demand with captions and transcript at " + width, async t => {
    const page = await visit(t, width);
    const video = page.locator("#video video");
    assert.equal(await video.locator("source").count(), 2);
    assert.equal(await video.locator("source").first().getAttribute("src"), "assets/video/tab-scoot.mp4");
    assert.equal(await video.locator("source").last().getAttribute("src"), "assets/video/tab-scoot.webm");
    assert.equal(await page.locator("#video .watch-info a").getAttribute("href"), "assets/video/tab-scoot.mp4");
    await page.locator('.intro a[href="#video"]').press("Enter");
    await page.waitForURL(base + "#video");
    assert(await video.evaluate(async el => {
      const poster = new Image();
      poster.src = el.poster;
      await poster.decode();
      return el.controls && !el.autoplay && el.playsInline && el.paused &&
        el.preload === "none" && el.readyState === 0 && poster.width === 1920 && poster.height === 1080 &&
        !performance.getEntriesByType("resource").some(r => /\.(webm|mp4)$/.test(r.name));
    }));
    await page.locator("#video summary").press("Enter");
    const transcript = await page.locator("#video details[open]").innerText();
    assert.match(transcript, /pin it for quick access.*seven accent colours/s);
    assert.match(transcript, /19 tabs.*18 tabs.*Temple gardens.*17 remaining/s);
    assert.match(transcript, /Ctrl\+Shift\+K.*train.*Enter.*Train times/);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const result = await video.evaluate(async el => {
      el.muted = true;
      el.textTracks[0].mode = "hidden";
      await el.play();
      await new Promise(resolve => el.addEventListener("timeupdate", resolve, { once: true }));
      el.pause();
      return [el.duration, el.currentTime, el.videoWidth, el.videoHeight, el.currentSrc];
    });
    assert(Math.abs(result[0] - 42) < 0.1 && result[1] > 0);
    assert.equal(result[2] / result[3], 16 / 9);
    const format = await video.evaluate(el =>
      el.canPlayType(el.querySelector("source").type) ? "mp4" : "webm");
    assert.equal(result[4], base + "assets/video/tab-scoot." + format);
    t.diagnostic("Decoded " + format);
    await page.waitForFunction(() => document.querySelector("video").textTracks[0].cues?.length > 1);
    await page.locator('#video a[href="#demo"]').click();
    await page.waitForURL(base + "#demo");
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
      assert.equal(await shot.getAttribute("src"), "assets/tour/" + name + "-" + theme + ".png?v=1.3.0");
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
