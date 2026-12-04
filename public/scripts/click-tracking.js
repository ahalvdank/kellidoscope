// Sends the site's counted clicks to Vercel Web Analytics as custom events (GoatCounter counts the
// same clicks itself), and keeps the link tag a visitor arrived with: a link such as /?ref=acme says
// which tagged link led to a visit. The tag lives in sessionStorage for the tab only, with no cookie,
// and says nothing about who the visitor is. Served as a file so the CSP needs no new hash.
(() => {
  // A short lowercase code. Anything else (an email address, a long token) is ignored, never stored.
  const TAG = /^[a-z0-9][a-z0-9-]{0,39}$/;
  const KEY = "ref";

  // Storage throws when the browser blocks it (private modes, disabled storage).
  function storage(action) {
    try {
      return action(window.sessionStorage);
    } catch (error) {
      if (error instanceof DOMException) return null;
      throw error;
    }
  }

  const fromUrl = (new URLSearchParams(window.location.search).get("ref") ?? "").toLowerCase();
  const arrived = TAG.test(fromUrl) ? fromUrl : null;
  if (arrived) storage((s) => s.setItem(KEY, arrived));

  // Vercel's queue: its script, whenever it loads, sends what is waiting here.
  window.va = window.va || function () {
    (window.vaq = window.vaq || []).push(arguments);
  };

  /** Records one named click, with the link tag ("none" without one) and the page it happened on. */
  window.trackClick = (name) => {
    const ref = arrived ?? storage((s) => s.getItem(KEY)) ?? "none";
    window.va("event", { name, data: { ref, page: window.location.pathname } });
  };

  // Delegated, so links drawn after load are covered. Middle clicks arrive as auxclick, button 1.
  function onClick(event) {
    if (event.type === "auxclick" && event.button !== 1) return;
    const el = event.target instanceof Element ? event.target.closest("[data-goatcounter-click]") : null;
    if (el) window.trackClick(el.getAttribute("data-goatcounter-click"));
  }
  document.addEventListener("click", onClick, true);
  document.addEventListener("auxclick", onClick, true);
})();
