// Opens the closed <details> boxes around the target of an in-page link, so a jump-list entry or a
// shared link to a heading inside a box shows that heading. Current Chromium and WebKit open the box
// natively on fragment navigation; this is the fallback for browsers that do not. Served as a file
// (not inline) so the CSP needs no new hash.
(() => {
  /** Opens every closed <details> around the element the hash names; returns that element if one opened. */
  function openBoxesAround(hash) {
    if (!hash || hash.length < 2 || hash[0] !== "#") return null;
    let id;
    try {
      id = decodeURIComponent(hash.slice(1));
    } catch (error) {
      // A malformed %-escape cannot name an element on this page, so there is nothing to open.
      if (error instanceof URIError) return null;
      throw error;
    }
    const target = document.getElementById(id);
    if (!target) return null;
    let opened = false;
    for (let el = target.parentElement; el; el = el.parentElement) {
      if (el instanceof HTMLDetailsElement && !el.open) {
        el.open = true;
        opened = true;
      }
    }
    return opened ? target : null;
  }

  // A click opens the box before the browser follows the link, so its own scroll finds the target.
  // This also covers a click on the hash already in the URL, which fires no hashchange.
  document.addEventListener("click", (event) => {
    const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
    if (link) openBoxesAround(link.getAttribute("href"));
  });
  // Back/forward and typed hashes: the browser has already tried to scroll, so scroll again once open.
  window.addEventListener("hashchange", () => openBoxesAround(location.hash)?.scrollIntoView());
  // A page opened with a hash, such as a shared link.
  openBoxesAround(location.hash)?.scrollIntoView();
})();
