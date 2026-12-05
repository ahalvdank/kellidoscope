// The light/dark choice. With none stored the page follows the system (CSS alone does that, so this
// file is only needed for the visitor's override). Loaded without defer, ahead of the body, so a
// stored choice applies before anything is painted. Served from public/ so the CSP needs no new hash.
(() => {
  const KEY = "theme";
  const ORDER = ["system", "light", "dark"];
  const root = document.documentElement;

  // Storage throws when the browser blocks it (private modes, disabled storage).
  function storage(action) {
    try {
      return action(window.localStorage);
    } catch (error) {
      if (error instanceof DOMException) return null;
      throw error;
    }
  }

  const stored = () => {
    const value = storage((s) => s.getItem(KEY));
    return value === "light" || value === "dark" ? value : "system";
  };

  let choice = stored();
  function apply() {
    if (choice === "system") delete root.dataset.theme;
    else root.dataset.theme = choice;
    const name = (c) => c[0].toUpperCase() + c.slice(1);
    const next = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length];
    for (const button of document.querySelectorAll("[data-theme-toggle]")) {
      button.hidden = false;
      button.dataset.choice = choice;
      const label = `Color theme: ${name(choice)}. Switch to ${name(next)}`;
      button.setAttribute("aria-label", label);
      button.title = label;
    }
  }
  apply();

  document.addEventListener("DOMContentLoaded", apply);
  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element) || !event.target.closest("[data-theme-toggle]")) return;
    choice = ORDER[(ORDER.indexOf(choice) + 1) % ORDER.length];
    storage((s) => (choice === "system" ? s.removeItem(KEY) : s.setItem(KEY, choice)));
    apply();
  });
  // A choice made in another tab applies here too.
  window.addEventListener("storage", (event) => {
    if (event.key !== KEY) return;
    choice = stored();
    apply();
  });
})();
