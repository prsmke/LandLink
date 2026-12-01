/* LandLink app shell: mobile drawer, signed-in user chip, toasts and hash-view routing.
   Used by admin.html and agent.html (the member dashboard has its own equivalent).
   Markup contract: #dl-app, #dl-burger, #dl-scrim, #dl-user[data-role-label], #dl-toasts,
   optional [data-view] sections + .dl-nav a[data-nav]. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

  const app = $("#dl-app");
  if (!app) return;

  /* ---------- Drawer ---------- */
  const burger = $("#dl-burger");
  const setDrawer = (open) => {
    app.classList.toggle("nav-open", open);
    burger?.setAttribute("aria-expanded", String(open));
  };
  burger?.addEventListener("click", () => setDrawer(!app.classList.contains("nav-open")));
  $("#dl-scrim")?.addEventListener("click", () => setDrawer(false));
  document.addEventListener("keydown", (e) => e.key === "Escape" && setDrawer(false));
  $(".dl-nav")?.addEventListener("click", (e) => e.target.closest("a,button") && setDrawer(false));

  /* ---------- Toasts ---------- */
  function toast(msg, isError) {
    if (!msg) return;
    let host = $("#dl-toasts");
    if (!host) {
      host = document.createElement("div");
      host.id = "dl-toasts";
      host.className = "dl-toasts";
      app.appendChild(host);
    }
    const t = document.createElement("div");
    t.className = "dl-toast" + (isError ? " error" : "");
    t.textContent = msg;
    host.appendChild(t);
    setTimeout(() => t.remove(), 4500);
  }

  /* ---------- User chip ---------- */
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  function fillUser(profile, photoUrl) {
    const box = $("#dl-user");
    if (!box || !profile) return;
    const label = box.dataset.roleLabel || "";
    const esc = window.llEscape || ((s) => s);
    box.innerHTML = `<div class="dl-avatar">${photoUrl || profile.avatar_url ? `<img src="${esc(photoUrl || profile.avatar_url)}" alt="">` : esc(initials(profile.full_name || profile.email))}</div>
      <div class="dl-user-text"><span class="dl-user-name">${esc(profile.full_name || "Account")}</span><span class="dl-user-email">${esc(label || profile.email || "")}</span></div>`;
  }

  /* ---------- Hash views (agent portal) ---------- */
  const views = $$("[data-view]");
  function route() {
    if (!views.length) return;
    const names = views.map((v) => v.dataset.view);
    let h = (location.hash || "").replace("#", "");
    if (!names.includes(h)) h = names[0];
    views.forEach((v) => (v.hidden = v.dataset.view !== h));
    $$(".dl-nav a[data-nav]").forEach((a) =>
      a.dataset.nav === h ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"),
    );
    const title = views.find((v) => v.dataset.view === h)?.dataset.title;
    if (title) document.title = title + " | LandLink";
    window.scrollTo(0, 0);
  }
  window.addEventListener("hashchange", route);
  route();

  window.llShell = { toast, fillUser, route, closeDrawer: () => setDrawer(false) };

  /* Auto-fill the user chip when the page opts in. */
  if ($("#dl-user")?.hasAttribute("data-auto")) {
    document.addEventListener("DOMContentLoaded", async () => {
      if (!window.llReady) return;
      try {
        fillUser(await window.llProfile());
      } catch (_) {}
    });
  }
})();
