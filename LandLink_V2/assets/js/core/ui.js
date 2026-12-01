/* LandLink UI helpers: scroll reveal, count-up numbers, toast. Respects reduced motion. */
(() => {
  "use strict";
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---- Scroll reveal: add data-reveal (optionally data-delay="120") ---- */
  let io = null;
  function observe(root = document) {
    const els = root.querySelectorAll("[data-reveal]:not(.is-visible)");
    if (reduce || !("IntersectionObserver" in window)) {
      els.forEach((el) => el.classList.add("is-visible"));
      return;
    }
    io =
      io ||
      new IntersectionObserver(
        (entries) => {
          entries.forEach((en) => {
            if (!en.isIntersecting) return;
            const el = en.target;
            const delay = Number(el.dataset.delay) || 0;
            el.style.transitionDelay = delay + "ms";
            el.classList.add("is-visible");
            io.unobserve(el);
            // Hand the element back to its own hover transitions once revealed.
            setTimeout(() => {
              el.removeAttribute("data-reveal");
              el.style.transitionDelay = "";
            }, delay + 900);
          });
        },
        { threshold: 0.12, rootMargin: "0px 0px -6% 0px" },
      );
    els.forEach((el) => io.observe(el));
  }

  /* ---- Count-up: <span data-count="1240" data-suffix="+"> ---- */
  function countUp(el) {
    const target = Number(el.dataset.count) || 0;
    const suffix = el.dataset.suffix || "";
    const fmt = (n) => Math.round(n).toLocaleString("en-PH") + suffix;
    if (reduce || target === 0) {
      el.textContent = fmt(target);
      return;
    }
    const dur = 1100;
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      el.textContent = fmt(target * (1 - Math.pow(1 - p, 3)));
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
  function observeCounts(root = document) {
    const els = root.querySelectorAll("[data-count]");
    if (!("IntersectionObserver" in window)) return els.forEach(countUp);
    const o = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) {
            countUp(en.target);
            o.unobserve(en.target);
          }
        }),
      { threshold: 0.4 },
    );
    els.forEach((el) => o.observe(el));
  }

  /* ---- Toast (replaces browser alert) ---- */
  function toast(message, type = "info") {
    let host = document.getElementById("toast-host");
    if (!host) {
      host = document.createElement("div");
      host.id = "toast-host";
      host.setAttribute("role", "status");
      host.setAttribute("aria-live", "polite");
      document.body.appendChild(host);
    }
    const t = document.createElement("div");
    t.className = "toast toast-" + type;
    t.textContent = message;
    host.appendChild(t);
    requestAnimationFrame(() => t.classList.add("show"));
    setTimeout(() => {
      t.classList.remove("show");
      setTimeout(() => t.remove(), 300);
    }, 3200);
  }

  window.llUI = { observe, observeCounts, countUp, toast };
  const init = () => {
    observe();
    observeCounts();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
