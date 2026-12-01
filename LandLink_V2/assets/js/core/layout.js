/* LandLink shared layout: one header + footer for every public page.
   Usage: <div data-ll-header></div> ... <div data-ll-footer></div>, then load this script.
   Auth-aware: swaps Login/Sign up for Dashboard/Log out when a Supabase session exists. */
(() => {
  "use strict";


  const LINKS = [
    { href: "index.html", label: "Home", match: ["index.html", ""] },
    { href: "index.html#listings", label: "Properties", match: [] },
    { href: "index.html#agents", label: "Agents", match: [] },
    { href: "about.html", label: "About", match: ["about.html"] },
    { href: "contact.html", label: "Contact", match: ["contact.html"] },
  ];

  const page = location.pathname.split("/").pop() || "index.html";

  function headerHTML() {
    const links = LINKS.map((l) => {
      const active = l.match.includes(page) ? ' aria-current="page"' : "";
      return `<a href="${l.href}"${active}>${l.label}</a>`;
    }).join("");
    return `<header class="site-header" id="site-header">
      <div class="site-header-inner">
        <a class="brand" href="index.html" aria-label="LandLink home"><img class="brand-logo" src="assets/img/logo-horizontal.svg" alt="LandLink" width="169" height="40" /></a>
        <button class="menu-toggle" id="menu-toggle" aria-label="Open menu" aria-expanded="false" aria-controls="site-nav">
          <span></span><span></span><span></span>
        </button>
        <nav class="site-nav" id="site-nav" aria-label="Primary">
          <div class="site-nav-links">${links}</div>
          <div class="site-nav-actions" id="nav-actions">
            <a class="nav-link-quiet" href="login.html" id="nav-login">Log in</a>
            <a class="btn btn-primary btn-sm" href="signup.html" id="nav-signup">Sign up</a>
          </div>
        </nav>
      </div>
    </header>`;
  }

  function footerHTML() {
    return `<footer class="site-footer">
      <div class="site-footer-inner">
        <div class="footer-brand">
          <a class="brand" href="index.html" aria-label="LandLink home"><img class="brand-logo" src="assets/img/logo-horizontal-light.svg" alt="LandLink" width="185" height="44" loading="lazy" /></a>
          <p>A land lease, rental and sales marketplace for Davao City. Browse verified listings and talk to a real agent.</p>
        </div>
        <div>
          <h4>Explore</h4>
          <a href="index.html#listings">Properties</a>
          <a href="index.html#agents">Our agents</a>
          <a href="inquiry.html">Make an inquiry</a>
        </div>
        <div>
          <h4>Company</h4>
          <a href="about.html">About us</a>
          <a href="contact.html">Contact</a>
          <a href="signup.html">List your land</a>
          <a href="signup.html?type=agent">Become an agent</a>
        </div>
        <div>
          <h4>Reach us</h4>
          <p>+63 912 345 6789<br>info@landlink.com<br>Davao City, Philippines</p>
        </div>
      </div>
      <div class="site-footer-base"><span>© ${new Date().getFullYear()} LandLink. All rights reserved.</span></div>
    </footer>`;
  }

  function mount() {
    const h = document.querySelector("[data-ll-header]");
    const f = document.querySelector("[data-ll-footer]");
    if (h) h.outerHTML = headerHTML();
    if (f) f.outerHTML = footerHTML();

    const header = document.getElementById("site-header");
    const toggle = document.getElementById("menu-toggle");
    const nav = document.getElementById("site-nav");
    if (toggle && nav) {
      const set = (open) => {
        nav.classList.toggle("open", open);
        toggle.classList.toggle("open", open);
        toggle.setAttribute("aria-expanded", String(open));
        document.body.classList.toggle("nav-open", open);
      };
      toggle.addEventListener("click", () => set(!nav.classList.contains("open")));
      nav.addEventListener("click", (e) => e.target.closest("a,button.btn") && set(false));
      document.addEventListener("keydown", (e) => e.key === "Escape" && set(false));
    }
    if (header) {
      const onScroll = () => header.classList.toggle("scrolled", window.scrollY > 8);
      onScroll();
      window.addEventListener("scroll", onScroll, { passive: true });
    }
    applyAuthState();
  }

  async function applyAuthState() {
    if (!window.llReady || !window.sb) return;
    try {
      const {
        data: { user },
      } = await sb.auth.getUser();
      if (!user) return;
      const box = document.getElementById("nav-actions");
      if (!box) return;
      let dest = "dashboard.html";
      try {
        const { data } = await sb.from("profiles").select("role").eq("id", user.id).single();
        if (data?.role === "admin") dest = "admin.html";
        else if (data?.role === "agent") dest = "agent.html";
      } catch (_) {}
      box.innerHTML = `<a class="nav-link-quiet" href="messages.html">Messages</a>
        <a class="btn btn-primary btn-sm" href="${dest}">${dest === "admin.html" ? "Admin" : dest === "agent.html" ? "Agent portal" : "Dashboard"}</a>
        <button class="nav-link-quiet" id="nav-logout" type="button">Log out</button>`;
      document.getElementById("nav-logout").onclick = async () => {
        await sb.auth.signOut();
        location.href = "index.html";
      };
      window.dispatchEvent(new CustomEvent("ll:auth", { detail: { user, dest } }));
    } catch (_) {}
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
