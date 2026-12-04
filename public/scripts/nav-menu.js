// Closes the top bar's menus the way visitors expect: a click outside, Escape (focus returns to the
// menu's button), or following one of its links. The menus themselves are <details>, so they open and
// close without this file. Served from public/ so the CSP needs no new hash.
(() => {
  const menus = () => Array.from(document.querySelectorAll("header.site-topbar details[data-menu][open]"));

  document.addEventListener("click", (event) => {
    if (!(event.target instanceof Element)) return;
    const followed = event.target.closest("a[href]");
    for (const menu of menus()) {
      if (followed || !menu.contains(event.target)) menu.open = false;
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    for (const menu of menus()) {
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }
  });
})();
