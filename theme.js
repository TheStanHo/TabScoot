// Set the theme before loading styles to avoid a flash on navigation.
const systemTheme = window.matchMedia("(prefers-color-scheme: dark)");
let preference;
try {
  preference = localStorage.getItem("tabscoot-theme");
} catch {
  /* Storage may be disabled. */
}
function setTheme() {
  document.documentElement.classList.toggle(
    "night",
    preference ? preference === "dark" : systemTheme.matches,
  );
}
setTheme();
