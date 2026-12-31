# Tab Scoot website

GitHub Pages serves this site from the repository root. Keep `CNAME` (tabscoot.stanho.dev) and `.nojekyll` in place. The site uses static HTML, CSS, JavaScript and local images. No build or backend is required.

- [Homepage](https://tabscoot.stanho.dev/) uses sample tabs for the demo. It never reads the visitor’s tabs.
- [Saving guide](guides/how-to-save-chrome-tabs/index.html) compares bookmarks, Chrome groups and Tab Scoot. Serve from the site root and use the trailing slash in guide URLs.
- [Search guide](guides/how-to-search-open-tabs-in-chrome/index.html) uses original Tab Search and Tab Scoot screenshots from an isolated Chromium profile. Use the same sample project tabs and query for both captures.
- [Saved groups guide](guides/how-to-reopen-saved-tab-groups-in-chrome/index.html) covers Chrome groups and Tab Scoot separately. Capture the bookmarks bar setting, the three-page Product launch group and Skip Duplicates in an isolated profile.
- [Help & FAQ](support/index.html) uses native disclosures and a public support email. Keep the store link untagged and check instructions against the published version.
- [Privacy policy](https://tabscoot.stanho.dev/privacy.html) is the URL registered with the Chrome Web Store. Keep this path stable and review the wording against extension behaviour and store disclosures before each release.
- `theme.js` applies the system theme before rendering. A manual override is stored locally under `tabscoot-theme`. The tour preview switch only changes the screenshot.
- `assets/tour/` contains light and dark captures from a test profile. Keep both versions of each screen in sync with the `data-screen` values in `index.html`. Use only sample data in screenshots.
- Keep extension source and build artefacts in the private extension repository.

## Website tests

Use Node.js 22 and run the following from this directory.

```sh
npm ci
npx playwright-core install chromium
npm test
```

To reuse an existing Chromium installation, set `CHROMIUM_PATH` to its executable and skip the browser download.
Tests serve the checked-out files through Playwright at an isolated test origin. They cover narrow and wide
layouts, release links, keyboard help, all twelve tour images, themes, blocked storage,
reduced motion and the 30-second Undo window. GitHub Actions runs these checks on pushes and pull requests.

The 1.3.0 tour uses sample Kyoto travel pages. Capture the popup at 384 × 552 CSS pixels with
a device scale factor of 2. When replacing images, update the preview version in `index.html`,
`site.js` and the tour test. Refresh the stylesheet and script cache keys on all pages.

## Social sharing cards

The homepage, all three guides, support page and privacy policy each reference a dedicated 1200 × 630 PNG in
`assets/promo/`. Keep Open Graph and X card metadata in the HTML so it works without JavaScript.
Run `npm run social:cards` from the repository root to rebuild the six PNGs with Chromium
and the existing scooter SVG. Font metrics vary by system. The originals use Segoe UI and Georgia.
Commit the rendered files so deployment needs no build step.

Run `npm test` to check metadata, decoded images and crop margins. The pixel check uses
the current cream, orange and mint palette. Review it if the artwork changes. Inspect centred
1:1, 1.91:1 and 2:1 previews visually and check the deployed links in platform preview tools.

## Preview and release

The homepage link `/#video` opens the 42-second demo section. Keep the exported media
in `assets/video/`. The player uses native controls, a poster, captions and a transcript.
After publishing, check playback, seeking and the direct MP4 link over HTTPS.
Include both MP4 and WebM when updating a release and keep the captions in sync.

Serve this directory locally with a static server such as `python -m http.server 8000 --bind 127.0.0.1`. Check all pages on desktop and mobile, including the theme preference, reduced motion, sample tab restoration and every tour preview. Verify all installation links point to [Tab Scoot on the Chrome Web Store](https://chromewebstore.google.com/detail/tab-scoot/dogcmijabanficaningapbahnikikemm).

After publishing through GitHub Pages, check the homepage, guides, support page and policy at the custom domain.
Run `node --test tests/https.live.mjs` to check public HTTP redirects and HTTPS responses.
This optional check uses the network. The regular `npm test` suite checks the local sitemap,
crawler instructions, canonical links, social cards, structured data and internal links offline.
When adding a page, include its canonical URL in `sitemap.xml` and extend the page checks.
