const mode = document.querySelector("#mode");
const screens = document.querySelectorAll("[data-screen]");
const previews = document.querySelectorAll("[data-theme]");
const shot = document.querySelector(".shot");
let selected = screens[0];
let previewTheme;

function showPreview() {
  if (!shot) return;
  shot.src = "assets/tour/" + selected.dataset.screen + "-" + previewTheme + ".png?v=1.3.0";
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
const sample = document.querySelector("#sample-action");
if (sample) {
  const remove = document.querySelector("#sample-delete");
  const status = document.querySelector(".mini [role=status]");
  const states = {
    open: [status.textContent, sample.textContent],
    saved: ["6 tabs saved. Kyoto notes stays open.", "Restore 6 tabs"],
    deleted: ["Session deleted. Undo within 30 seconds.", "Undo"],
    expired: ["Undo expired. Kyoto notes is still open.", "Restart demo"],
  };
  let state = "open";
  let expires;
  let timer;
  function render(next) {
    clearTimeout(timer);
    state = next;
    document.querySelector(".tabbar").classList.toggle("tidy", state !== "open");
    remove.hidden = state !== "saved";
    [status.textContent, sample.textContent] = states[state];
  }
  remove.addEventListener("click", () => {
    expires = Date.now() + 30000;
    render("deleted");
    timer = setTimeout(() => render("expired"), 30000);
    sample.focus({ preventScroll: true });
  });
  sample.addEventListener("click", () => {
    if (state === "deleted") render(Date.now() < expires ? "saved" : "expired");
    else render(state === "open" ? "saved" : "open");
  });
}
