import { chromium } from "playwright-core";
import { readFile } from "node:fs/promises";

// Keep the rider and all copy inside the intersection of square and wide crops.
const cards = {
  home: ["Clear your tabs.", "Keep your place."],
  guide: ["Save Chrome tabs", "for later"],
  search: ["Search open tabs", "in Chrome"],
  groups: ["Reopen saved", "tab groups"],
  support: ["Help &amp; FAQ", "for Tab Scoot"],
  privacy: ["Your tabs stay", "on your device."],
};
const rider = (await readFile("assets/scoot.svg")).toString("base64");
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  for (const [id, lines] of Object.entries(cards)) {
    await page.setContent(`
      <style>
        body { margin:0; color:#fff9e9; background:#101e2e; text-align:center; }
        svg { position:absolute; inset:0; z-index:-1; }
        main { display:grid; justify-items:center; padding-top:48px; }
        strong { font: bold 54px/1.1 "Segoe UI", sans-serif; letter-spacing:-2px; }
        img { width:420px; margin:12px auto 0; }
        h1 { margin:6px 0 0; font:bold 62px/1.08 Georgia, serif; letter-spacing:-2.5px; }
        em { color:#74eabd; }
      </style>
      <svg viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <path id="star" d="M0 -20 Q2 -2 15 0 Q2 2 0 20 Q-2 2 -15 0 Q-2 -2 0 -20" fill="#ffbe57"/>
          <path id="pine" d="M0 0l-18 41h10l-20 43h19l-24 45h66L9 84h19L8 41h10Z"/>
        </defs>
        <circle cx="1012" cy="155" r="56" fill="#fff2c5"/>
        <circle cx="988" cy="135" r="53" fill="#101e2e"/>
        <g fill="#25435b">
          <path d="M0 268Q118 170 200 258C360 450 205 612 600 680C975 610 845 244 1200 220V700H0Z"/>
        </g>
        <g fill="#15554e">
          <path d="M0 280C365 306 180 670 600 674C1040 672 870 320 1200 346V700H0Z"/>
          <use href="#pine" transform="translate(155 217) scale(1.25)"/>
          <use href="#pine" x="211" y="292"/><use href="#pine" x="1026" y="263"/>
        </g>
        <path fill="#21846c" d="M0 390Q170 393 320 630H0ZM1200 434Q1030 435 900 630H1200Z"/>
        <path fill="#56c7a4" d="M0 501Q105 499 269 630H0ZM1200 513Q1097 527 941 630H1200Z"/>
        <use href="#star" x="106" y="102"/><use href="#star" x="371" y="207"/>
        <use href="#star" x="842" y="293"/><use href="#star" x="1114" y="231"/>
        <use href="#star" transform="translate(298 137) scale(.5)"/>
        <use href="#star" transform="translate(798 90) scale(.6)"/>
        <use href="#star" transform="translate(880 192) scale(.4)"/>
      </svg>
      <main>
        <strong>Tab Scoot</strong>
        <img src="data:image/svg+xml;base64,${rider}">
        <h1>${lines[0]}<br><em>${lines[1]}</em></h1>
      </main>`);
    await page.locator("img").evaluate(img => img.decode());
    for (const box of await page.locator("main > *").evaluateAll(els => els.map(el => el.getBoundingClientRect().toJSON()))) {
      if (box.left < 315 || box.right > 885 || box.top < 35 || box.bottom > 595)
        throw new Error(id + " exceeds the shared crop area");
    }
    await page.screenshot({ path: "assets/promo/social-" + id + ".png" });
  }
} finally {
  await browser.close();
}
