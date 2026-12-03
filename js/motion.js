// motion.js – slow, modern entrance motion (visual only)
// --------------------------------------------------------------
// Cards, headings and the hero content fade up gently the first time they scroll
// into view, one after another. This file only adds CSS classes: it does not touch
// any data, form or page behaviour. Load it in <head> so content starts hidden
// before the first paint (no flash). Visitors who prefer reduced motion see the
// page exactly as before.
(function () {
  "use strict";
  if (!("IntersectionObserver" in window) || !("MutationObserver" in window)) return;
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  // keep in sync with the "Modern entrance motion" block in css/style.css
  const SELECTOR = [
    ".hero-saas .container > *",
    "section h2", "section h2 + p",
    "#page-content-wrapper h1", "#page-content-wrapper h2",
    ".card"
  ].join(",");
  const STAGGER_MS = 90;     // gap between neighbours appearing
  const MAX_DELAY_MS = 450;  // long lists don't keep the last item waiting

  document.documentElement.classList.add("cs-motion");

  const show = (el) => el.classList.add("is-in");

  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (!entry.isIntersecting) return;
      const el = entry.target;
      observer.unobserve(el);
      const siblings = Array.from(el.parentElement ? el.parentElement.children : [])
        .filter((n) => n.classList.contains("cs-reveal") && !n.classList.contains("is-in"));
      el.style.transitionDelay = Math.min(Math.max(0, siblings.indexOf(el)) * STAGGER_MS, MAX_DELAY_MS) + "ms";
      show(el);
      // after the entrance, hover effects get their normal timing back
      setTimeout(() => { el.style.transitionDelay = ""; }, 1500);
    });
  }, { rootMargin: "0px 0px -6% 0px", threshold: 0.06 });

  function prepare(root) {
    const found = root.querySelectorAll ? root.querySelectorAll(SELECTOR) : [];
    found.forEach((el) => {
      if (el.classList.contains("is-in") || el.classList.contains("cs-reveal")) return;
      // modals, menus and toasts have their own motion; nested items move with their parent
      if (el.closest(".modal, .dropdown-menu, .toast, .offcanvas") || (el.parentElement && el.parentElement.closest(".cs-reveal"))) {
        show(el);
        return;
      }
      el.classList.add("cs-reveal");
      observer.observe(el);
    });
  }

  function start() {
    prepare(document);
    // cards that page scripts render later (lists, dashboards) get the same entrance
    new MutationObserver((mutations) => {
      mutations.forEach((m) => m.addedNodes.forEach((n) => {
        if (n.nodeType !== 1) return;
        if (n.matches && n.matches(SELECTOR) && n.parentElement) prepare(n.parentElement);
        else prepare(n);
      }));
    }).observe(document.body, { childList: true, subtree: true });
    // safety net: never leave anything hidden by accident
    setTimeout(() => {
      document.querySelectorAll(SELECTOR).forEach((el) => {
        if (el.classList.contains("is-in")) return;
        if (!el.classList.contains("cs-reveal")) { show(el); return; }
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight && r.bottom > 0) show(el);
      });
    }, 2500);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start);
  else start();
})();
