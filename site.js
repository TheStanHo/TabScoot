const mode = document.querySelector("#mode");
const screens = document.querySelectorAll("[data-screen]");
const previews = document.querySelectorAll("[data-theme]");
const shot = document.querySelector(".shot");
let selected = screens[0];
let previewTheme;

function showPreview() {
  if (!shot) return;
  shot.src = "assets/tour/" + selected.dataset.screen + "-" + previewTheme + ".png";
  shot.alt = "Tab Scoot in " + previewTheme + " mode — " + selected.querySelector("span").textContent;
  for (const button of previews)
    button.setAttribute("aria-pressed", button.dataset.theme === previewTheme);
}

function syncTheme() {
  setTheme();
  const dark = document.documentElement.classList.contains("night");
  mode.setAttribute("aria-label", dark ? "Switch to light mode" : "Switch to dark mode");
  previewTheme = dark ? "dark" : "light";
  showPreview();
}
mode.addEventListener("click", () => {
  preference = document.documentElement.classList.contains("night") ? "light" : "dark";
  try {
    localStorage.setItem("tabscoot-theme", preference);
  } catch {
    /* Keep this page usable without storage. */
  }
  syncTheme();
});
systemTheme.addEventListener("change", () => {
  if (!preference) syncTheme();
});
syncTheme();

for (const button of previews)
  button.addEventListener("click", () => {
    previewTheme = button.dataset.theme;
    showPreview();
  });
for (const button of screens)
  button.addEventListener("click", () => {
    selected = button;
    for (const option of screens) {
      option.setAttribute("aria-pressed", option === selected);
      option.nextElementSibling.hidden = option !== selected;
    }
    showPreview();
  });
const sample = document.querySelector(".mini button");
sample?.addEventListener("click", () => {
  const tidy = document.querySelector(".tabbar").classList.toggle("tidy");
  document.querySelector(".mini p").textContent = tidy
    ? "6 tabs saved. Kyoto notes stays open."
    : "7 tabs open. Keep Kyoto notes here.";
  sample.textContent = tidy ? "Restore 6 tabs" : "Set aside 6 tabs";
});
