# Tab Scoot website

GitHub Pages serves this site from the repository root. Keep `CNAME` (tabscoot.stanho.dev) and `.nojekyll` in place. The site uses static HTML, CSS, JavaScript and local images. No build or backend is required.

- [Homepage](https://tabscoot.stanho.dev/) uses sample tabs for the demo. It never reads the visitor’s tabs.
- [Privacy policy](https://tabscoot.stanho.dev/privacy.html) is the URL registered with the Chrome Web Store. Keep this path stable and review the wording against extension behaviour and store disclosures before each release.
- `theme.js` applies the system theme before rendering. A manual override is stored locally under `tabscoot-theme`. The tour preview switch only changes the screenshot.
- `assets/tour/` contains light and dark captures from a test profile. Keep both versions of each screen in sync with the `data-screen` values in `index.html`. Use only sample data in screenshots.
- Keep extension source and build artefacts in the private extension repository.

## Preview and release

Serve this directory locally with a static server such as `python -m http.server 8000 --bind 127.0.0.1`. Check both pages on desktop and mobile, including the theme preference, reduced motion, sample tab restoration and every tour preview. Verify all installation links point to [Tab Scoot on the Chrome Web Store](https://chromewebstore.google.com/detail/tab-scoot/dogcmijabanficaningapbahnikikemm).

After publishing through GitHub Pages, check the homepage and policy at the custom domain.
