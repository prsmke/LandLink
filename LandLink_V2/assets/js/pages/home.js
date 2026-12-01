/* LandLink homepage: live listings + agents, filters, detail drawer.
   Data: approved rows from public.listings (joined to public.agents), active agents,
   and approved public documents. Falls back to clearly labelled samples when empty. */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.llEscape(s);
  const money = (n) => window.llMoney(n);

  /* ------------------------------------------------------------------ constants */
  const PER_PAGE = 9;
  const TEAM = {
    id: "team",
    full_name: "LandLink Property Desk",
    title: "Customer support",
    email: "info@landlink.com",
    phone: "+63 912 345 6789",
    isTeam: true,
  };
  const KIND = { sale: "For sale", lease: "For lease", rent: "For rent" };
  const PERIOD = { month: "/ mo", year: "/ yr", "sqm-month": "/ sqm / mo", "sqm-year": "/ sqm / yr" };
  const PERIOD_LONG = { month: "per month", year: "per year", "sqm-month": "per sqm per month", "sqm-year": "per sqm per year" };
  const DOC_LABELS = {
    tct: "Transfer Certificate of Title (TCT)",
    oct: "Original Certificate of Title (OCT)",
    "certified-copy": "Certified True Copy of Title",
    "deed-sale": "Deed of Absolute Sale",
    spa: "Special Power of Attorney (SPA)",
    "tax-declaration": "Tax Declaration",
    "tax-clearance": "Real Property Tax Clearance",
    "tax-receipt": "Real Property Tax Payment Receipt",
    "survey-plan": "Approved Survey Plan / Lot Plan",
    "zoning-cert": "Zoning Certification",
    "denr-cert": "DENR Certification",
    "dar-clearance": "DAR Clearance",
    "right-of-way": "Right-of-Way Documents",
    extrajudicial: "Extrajudicial Settlement of Estate",
    other: "Other Supporting Legal Documents",
  };
  const BLOB = "M400 120C520 100 650 170 690 290C735 420 660 560 540 640C430 715 280 700 190 600C100 500 105 340 190 240C240 180 320 130 400 120Z";
  const ICON = {
    pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>',
    area: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
    leaf: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 20A7 7 0 0 1 4 13c0-6 6-9 16-9 0 10-3 16-9 16Z"/><path d="M4 21c3-6 6-9 11-12"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 10a16 16 0 0 0 6 6l1.4-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2Z"/></svg>',
    mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
    doc: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8Z"/><path d="m9 14 2 2 4-4"/></svg>',
    link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1"/><path d="M14 11a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1"/></svg>',
    send: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/></svg>',
  };

  /* ------------------------------------------------------------------ sample data
     Shown only while the database has no approved listings. Display-only, never saved. */
  const SAMPLE_AGENTS = [
    { id: "sample-a1", full_name: "Maria Santos", title: "Senior Land Agent", email: "info@landlink.com", phone: "+63 912 345 6789", license_no: "REB-SAMPLE-001", service_areas: "Matina, Lanang, Buhangin", languages: "English, Tagalog, Bisaya", bio: "Sample agent profile.", sample: true },
    { id: "sample-a2", full_name: "Jun Dela Cruz", title: "Agricultural Land Specialist", email: "info@landlink.com", phone: "+63 912 345 6789", license_no: "REB-SAMPLE-002", service_areas: "Calinan, Marilog, Baguio District", languages: "English, Bisaya", bio: "Sample agent profile.", sample: true },
    { id: "sample-a3", full_name: "Aileen Reyes", title: "Commercial Property Agent", email: "info@landlink.com", phone: "+63 912 345 6789", license_no: "REB-SAMPLE-003", service_areas: "Toril, Bajada, Ecoland", languages: "English, Tagalog", bio: "Sample agent profile.", sample: true },
  ];
  const SAMPLE_LISTINGS = [
    {
      id: "seed-101", sample: true, agent_id: "sample-a1", title: "500 sqm Residential Lot", location: "Matina, Davao City", price: 2500000, area_sqm: 500, listing_kind: "sale", land_type: "Residential",
      description: "A residential lot in a convenient Davao City location. Confirm boundaries, title documents and viewing availability with your agent.",
      details: { legal_status: "Clean", title_type: "Clean title", payment_reference: "Bank financing" },
    },
    {
      id: "seed-102", sample: true, agent_id: "sample-a2", title: "2 Hectare Farm Land", location: "Calinan, Davao City", price: 15000, area_sqm: 20000, listing_kind: "lease", land_type: "Agricultural",
      description: "Spacious agricultural property suited to farming projects. Confirm lease terms and site access with your agent.",
      details: { lease_min_duration: "12", lease_max_duration: "60", lease_rate: "15000", lease_rate_period: "month", lease_payment: "Monthly, payable in advance", permitted_land_use: "Agriculture", tenant_can_build: "Negotiable", construction_type: "Temporary structures only", security_deposit: "30000", advance_lease: "15000" },
    },
    {
      id: "seed-103", sample: true, agent_id: "sample-a3", title: "Commercial Lot Along Highway", location: "Toril, Davao City", price: 40000, area_sqm: 300, listing_kind: "rent", land_type: "Commercial",
      description: "Commercial lot along a major road with potential for a business site. Arrange an inspection before making an offer.",
      details: { rental_rate_month: "40000", rental_period: "Minimum 12 months", allowed_uses: "Retail, office, food business" },
    },
  ];

  /* ------------------------------------------------------------------ state */
  const state = { listings: [], agents: [], docCounts: {}, sample: false, kind: "", page: 1, sort: "newest" };

  /* ------------------------------------------------------------------ helpers */
  const agentOf = (x) => x.agent || state.agents.find((a) => a.id === x.agent_id) || null;
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const refCode = (x) => "LL-" + String(x.id).replace(/[^a-z0-9]/gi, "").slice(-6).toUpperCase();
  const num = (v) => Number(v) || 0;
  const hectares = (sqm) => (num(sqm) / 10000).toLocaleString("en-PH", { maximumFractionDigits: 2 });
  const durationLabel = (v) => (v !== "" && v != null && /^\d+(\.\d+)?$/.test(String(v).trim()) ? `${v} months` : v);

  function priceSuffix(x) {
    if (x.listing_kind === "rent") return "/ mo";
    if (x.listing_kind === "lease") return PERIOD[x.details?.lease_rate_period] || "/ mo";
    return "";
  }
  function priceNote(x) {
    if (x.listing_kind === "sale" && num(x.area_sqm) > 0) return `${money(num(x.price) / num(x.area_sqm))} per sqm`;
    if (x.listing_kind === "lease") return PERIOD_LONG[x.details?.lease_rate_period] || "per month";
    if (x.listing_kind === "rent") return "per month";
    return "";
  }
  function mapsLink(x) {
    const raw = String(x.map_url || "").trim();
    if (/^https:\/\/(www\.)?(google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(raw)) return raw;
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(x.location || x.title || "Davao City");
  }
  function mapEmbed(x) {
    const key = window.LANDLINK_CONFIG?.GOOGLE_MAPS_API_KEY || "";
    const q = encodeURIComponent(x.location || x.title || "Davao City");
    return key
      ? `https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(key)}&q=${q}`
      : `https://www.google.com/maps?q=${q}&output=embed`;
  }
  function placeholder(x) {
    const rings = [0.2, 0.38, 0.56, 0.74, 0.92, 1.1]
      .map((s) => `<path d="${BLOB}" transform="translate(400 400) scale(${s}) translate(-400 -400)" fill="none" stroke="#fff" stroke-width="1.4" vector-effect="non-scaling-stroke"/>`)
      .join("");
    return `<div class="p-placeholder"><svg class="contour" viewBox="0 0 800 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${rings}</svg><span>${esc(x.land_type || "Land")}</span></div>`;
  }
  function media(x) {
    const photo = x.image_url || x.image;
    return photo ? `<img src="${esc(photo)}" alt="${esc(x.title)}" loading="lazy" decoding="async">` : placeholder(x);
  }
  function avatar(a, cls = "") {
    return `<span class="avatar ${cls}">${a.photo_url ? `<img src="${esc(a.photo_url)}" alt="${esc(a.full_name)}" loading="lazy">` : esc(initials(a.full_name))}</span>`;
  }
  const telHref = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");

  /* ------------------------------------------------------------------ data */
  async function load() {
    if (!window.llReady) return useSamples();
    try {
      let res = await sb.from("listings").select("*, agent:agents(*)").eq("status", "approved").order("created_at", { ascending: false });
      if (res.error) res = await sb.from("listings").select("*").eq("status", "approved").order("created_at", { ascending: false });
      const [ag, docs] = await Promise.all([
        sb.from("agents").select("*").eq("active", true).order("full_name"),
        sb.from("property_documents").select("listing_id").eq("visibility", "public").eq("review_status", "approved"),
      ]);
      state.agents = ag.error ? [] : ag.data || [];
      (docs.data || []).forEach((d) => (state.docCounts[d.listing_id] = (state.docCounts[d.listing_id] || 0) + 1));
      state.listings = res.error ? [] : res.data || [];
      if (!state.listings.length) return useSamples();
    } catch (e) {
      console.error("LandLink: failed to load listings", e);
      useSamples();
    }
  }
  function useSamples() {
    state.sample = true;
    state.listings = SAMPLE_LISTINGS;
    state.agents = SAMPLE_AGENTS;
  }

  /* ------------------------------------------------------------------ filtering */
  function filtered() {
    const q = ($("#search-input")?.value || "").trim().toLowerCase();
    const land = $("#land-filter")?.value || "";
    const minSize = num($("#size-filter")?.value);
    const items = state.listings.filter(
      (x) =>
        (!q || `${x.title} ${x.location} ${x.description || ""}`.toLowerCase().includes(q)) &&
        (!state.kind || x.listing_kind === state.kind) &&
        (!land || x.land_type === land) &&
        (!minSize || num(x.area_sqm) >= minSize),
    );
    const sorters = {
      newest: (a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0),
      "price-asc": (a, b) => num(a.price) - num(b.price),
      "price-desc": (a, b) => num(b.price) - num(a.price),
      "area-desc": (a, b) => num(b.area_sqm) - num(a.area_sqm),
    };
    return items.sort(sorters[state.sort] || sorters.newest);
  }
  const hasFilters = () => state.kind || $("#search-input")?.value.trim() || $("#land-filter")?.value || $("#size-filter")?.value;

  /* ------------------------------------------------------------------ cards */
  function card(x) {
    const a = agentOf(x) || TEAM;
    const docs = state.docCounts[x.id] || 0;
    return `<article class="p-card" data-id="${esc(x.id)}" data-reveal tabindex="0" aria-label="${esc(x.title)}">
      <div class="p-media">
        ${media(x)}
        <span class="badge ${esc(x.listing_kind)}">${esc(KIND[x.listing_kind] || x.listing_kind)}</span>
        ${state.sample ? '<span class="badge sample">Sample</span>' : ""}
        <div class="p-price">${money(x.price)}<small>${esc(priceSuffix(x))}</small></div>
        ${docs ? `<span class="doc-chip">${ICON.doc}${docs} verified doc${docs > 1 ? "s" : ""}</span>` : ""}
      </div>
      <div class="p-body">
        <h3 class="p-title">${esc(x.title)}</h3>
        <a class="p-loc" href="${esc(mapsLink(x))}" target="_blank" rel="noopener noreferrer" data-stop>${ICON.pin}${esc(x.location)}</a>
        <div class="meta-row">
          <span>${ICON.area}${num(x.area_sqm).toLocaleString()} sqm</span>
          <span>${ICON.leaf}${esc(x.land_type || "Land")}</span>
          ${priceNote(x) ? `<span>${esc(priceNote(x))}</span>` : ""}
        </div>
        <div class="p-foot">
          <div class="mini-agent">${avatar(a)}<div><strong>${esc(a.full_name)}</strong><small>${esc(a.title || "Agent")}</small></div></div>
          <button class="p-cta" type="button" tabindex="-1">Details ${ICON.arrow}</button>
        </div>
      </div>
    </article>`;
  }

  function render() {
    const items = filtered();
    const pages = Math.max(1, Math.ceil(items.length / PER_PAGE));
    if (state.page > pages) state.page = pages;
    const slice = items.slice((state.page - 1) * PER_PAGE, state.page * PER_PAGE);
    const grid = $("#property-grid");
    grid.setAttribute("aria-busy", "false");
    grid.innerHTML = slice.map(card).join("");
    window.llUI?.observe(grid);
    $("#result-count").textContent = `${items.length} propert${items.length === 1 ? "y" : "ies"}${state.sample ? " (sample listings)" : ""}`;
    $("#empty-state").classList.toggle("hidden", items.length > 0);
    $("#reset-filters").classList.toggle("hidden", !hasFilters());
    renderPagination(pages);
  }

  function renderPagination(pages) {
    const el = $("#pagination");
    if (pages <= 1) return (el.innerHTML = "");
    const btn = (label, p, extra = "") => `<button class="pagination-btn ${extra}" data-page="${p}" ${extra === "disabled" ? "disabled" : ""}>${label}</button>`;
    let html = btn("Prev", state.page - 1, state.page === 1 ? "disabled" : "");
    for (let i = 1; i <= pages; i++) html += `<button class="pagination-btn${i === state.page ? " active" : ""}" data-page="${i}">${i}</button>`;
    html += btn("Next", state.page + 1, state.page === pages ? "disabled" : "");
    el.innerHTML = html;
  }

  /* ------------------------------------------------------------------ stats + agents */
  function renderStats() {
    const L = state.listings;
    const areas = new Set(L.map((x) => String(x.location || "").split(",")[0].trim().toLowerCase()).filter(Boolean));
    const set = (id, v) => {
      const el = $(id);
      if (!el) return;
      el.dataset.count = v;
      el.textContent = "0";
    };
    set("#stat-listings", L.length);
    set("#stat-area", Math.round(L.reduce((s, x) => s + num(x.area_sqm), 0) / 10000));
    set("#stat-agents", state.agents.length);
    set("#stat-areas", areas.size);
    window.llUI?.observeCounts($("#stats-wrap"));
  }

  function renderAgents() {
    const grid = $("#agent-grid");
    const list = state.agents;
    $("#agents-empty").classList.toggle("hidden", list.length > 0);
    grid.innerHTML = list
      .map((a, i) => {
        const count = state.listings.filter((x) => x.agent_id === a.id).length;
        return `<article class="agent-card" data-reveal data-delay="${i * 90}">
          ${avatar(a)}
          <div><h3>${esc(a.full_name)}${a.sample ? ' <small style="font:600 11px var(--ui);opacity:.6">(sample)</small>' : ""}</h3><div class="role">${esc(a.title || "Property Agent")}</div></div>
          ${a.service_areas ? `<p>${esc(a.service_areas)}</p>` : ""}
          <div class="stat-line">${ICON.pin}${count} listing${count === 1 ? "" : "s"}${a.languages ? " · " + esc(a.languages) : ""}</div>
          <div class="agent-actions">
            ${a.phone ? `<a class="btn" href="${esc(telHref(a.phone))}">${ICON.phone}Call</a>` : ""}
            ${a.email ? `<a class="btn" href="mailto:${esc(a.email)}">${ICON.mail}Email</a>` : ""}
          </div>
        </article>`;
      })
      .join("");
    window.llUI?.observe(grid);
  }

  /* ------------------------------------------------------------------ details drawer */
  function extraFacts(x) {
    const d = { ...x, ...(x.details || {}) };
    const rows = [];
    const add = (label, value) => {
      if (value !== undefined && value !== null && String(value).trim() !== "") rows.push([label, value]);
    };
    if (x.listing_kind === "sale") {
      add("Legal status", d.legal_status);
      add("Title type", d.title_type);
      add("Payment", d.payment_reference);
    } else if (x.listing_kind === "lease") {
      add("Minimum term", durationLabel(d.lease_min_duration));
      add("Maximum term", durationLabel(d.lease_max_duration));
      add("Lease rate", d.lease_rate ? `${money(d.lease_rate)} ${PERIOD_LONG[d.lease_rate_period] || "per month"}` : "");
      add("Payment terms", d.lease_payment);
      add("Permitted use", d.permitted_land_use);
      add("Tenant may build", d.tenant_can_build);
      add("Construction", d.construction_type);
      add("Security deposit", d.security_deposit !== "" && d.security_deposit != null ? money(d.security_deposit) : "");
      add("Advance lease", d.advance_lease ? money(d.advance_lease) : "");
    } else if (x.listing_kind === "rent") {
      add("Monthly rate", d.rental_rate_month ? money(d.rental_rate_month) : "");
      add("Rental period", d.rental_period);
      add("Allowed uses", d.allowed_uses);
    }
    if (!rows.length) return "";
    const title = { sale: "Sale terms", lease: "Lease terms", rent: "Rental terms" }[x.listing_kind];
    return `<section class="d-section"><h3>${title}</h3><div class="facts">${rows.map(([l, v]) => `<div class="fact"><small>${esc(l)}</small><strong>${esc(v)}</strong></div>`).join("")}</div></section>`;
  }

  async function documentsHTML(x) {
    if (!window.llReady || state.sample) return "";
    try {
      const { data: docs, error } = await sb
        .from("property_documents")
        .select("*")
        .eq("listing_id", x.id)
        .eq("visibility", "public")
        .eq("review_status", "approved")
        .order("created_at", { ascending: false });
      if (error || !docs?.length) return "";
      const signed = await Promise.all(
        docs.map(async (d) => {
          const { data } = await sb.storage.from("property-legal-documents").createSignedUrl(d.file_path, 3600);
          return { ...d, url: data?.signedUrl || null };
        }),
      );
      const groups = {};
      signed.forEach((d) => (groups[d.document_category] = groups[d.document_category] || []).push(d));
      const html = Object.keys(groups)
        .map((cat) => {
          const rows = groups[cat]
            .map((d) => {
              const ext = (d.original_file_name.split(".").pop() || "file").slice(0, 4).toUpperCase();
              const inner = `<span class="ico">${esc(ext)}</span><span><strong>${esc(d.original_file_name)}</strong><small>Reviewed by LandLink</small></span>`;
              return d.url ? `<a class="doc-row" href="${esc(d.url)}" target="_blank" rel="noopener noreferrer">${inner}</a>` : `<div class="doc-row" style="opacity:.6">${inner}</div>`;
            })
            .join("");
          return `<div class="doc-cat">${esc(DOC_LABELS[cat] || cat)}</div><div class="doc-list">${rows}</div>`;
        })
        .join("");
      return `<section class="d-section"><h3>Legal documents</h3><p class="agent-note" style="margin:0 0 4px">Uploaded by the owner and approved by LandLink for public viewing.</p>${html}</section>`;
    } catch (e) {
      console.error("LandLink: documents failed", e);
      return "";
    }
  }

  function agentPanel(x) {
    const a = agentOf(x) || TEAM;
    return `<section class="d-section"><h3>${a.isTeam ? "Contact" : "Your agent"}</h3>
      <div class="agent-panel">
        ${a.isTeam ? '<span class="avatar">LL</span>' : avatar(a)}
        <div>
          <h4>${esc(a.full_name)}</h4>
          <div class="role">${esc(a.title || "Property Agent")}</div>
          ${a.license_no ? `<div class="lic">Licence ${esc(a.license_no)}</div>` : ""}
        </div>
        ${a.bio && !a.sample ? `<p class="agent-note" style="grid-column:1/-1;margin:0">${esc(a.bio)}</p>` : ""}
        ${a.service_areas ? `<p class="agent-note" style="grid-column:1/-1;margin:0"><strong>Areas:</strong> ${esc(a.service_areas)}${a.languages ? ` · <strong>Speaks:</strong> ${esc(a.languages)}` : ""}</p>` : ""}
        <div class="actions">
          ${a.phone ? `<a class="btn btn-ghost" href="${esc(telHref(a.phone))}">${ICON.phone}${esc(a.phone)}</a>` : ""}
          ${a.email ? `<a class="btn btn-ghost" href="mailto:${esc(a.email)}?subject=${encodeURIComponent("Inquiry: " + x.title + " (" + refCode(x) + ")")}">${ICON.mail}Email</a>` : ""}
        </div>
      </div></section>`;
  }

  let lastFocus = null;
  async function openDetails(id) {
    const x = state.listings.find((p) => String(p.id) === String(id));
    if (!x) return;
    lastFocus = document.activeElement;
    const panel = $("#detail-panel");
    const posted = x.created_at ? new Date(x.created_at).toLocaleDateString("en-PH", { month: "long", year: "numeric" }) : "";
    const perSqm = x.listing_kind === "sale" && num(x.area_sqm) ? money(num(x.price) / num(x.area_sqm)) : "";

    $("#detail-content").innerHTML = `
      <div class="d-hero">${media(x)}</div>
      <div class="d-body">
        <div>
          <span class="d-tag ${esc(x.listing_kind)}">${esc(KIND[x.listing_kind] || x.listing_kind)}</span>${state.sample ? ' <span class="d-tag lease">Sample listing</span>' : ""}
          <div class="d-title-row"><h2>${esc(x.title)}</h2></div>
          <a class="p-loc" href="${esc(mapsLink(x))}" target="_blank" rel="noopener noreferrer">${ICON.pin}${esc(x.location)} · Open in Google Maps</a>
        </div>
        <div class="d-price">${money(x.price)}<small>${esc(priceNote(x))}</small></div>
        <section class="d-section"><h3>At a glance</h3>
          <div class="facts">
            <div class="fact"><small>Lot area</small><strong>${num(x.area_sqm).toLocaleString()} sqm</strong></div>
            <div class="fact"><small>In hectares</small><strong>${hectares(x.area_sqm)} ha</strong></div>
            <div class="fact"><small>Land type</small><strong>${esc(x.land_type || "Land")}</strong></div>
            <div class="fact"><small>Listing type</small><strong>${esc(KIND[x.listing_kind] || x.listing_kind)}</strong></div>
            <div class="fact"><small>Reference</small><strong>${esc(refCode(x))}</strong></div>
            <div class="fact"><small>Listed</small><strong>${esc(posted || "Recently")}</strong></div>
          </div></section>
        ${agentPanel(x)}
        ${extraFacts(x)}
        <section class="d-section"><h3>About this property</h3><p class="prose">${esc(x.description || "Contact the agent for more information about this property.")}</p></section>
        <div id="detail-docs"></div>
        <section class="d-section"><h3>Location</h3>
          <div class="map-frame"><iframe title="Map showing ${esc(x.location)}" src="${esc(mapEmbed(x))}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe></div>
          <p class="agent-note" style="margin-top:10px">The pin is based on the address provided. Confirm the exact boundaries with your agent.</p></section>
      </div>`;
    const a = agentOf(x) || TEAM;
    $("#detail-actions").innerHTML = `
      ${a.phone ? `<a class="btn btn-ghost" href="${esc(telHref(a.phone))}">${ICON.phone}Call</a>` : ""}
      <button class="btn btn-primary" id="detail-inquire" type="button">${ICON.send}Send an inquiry</button>
      <button class="btn btn-ghost btn-icon" id="detail-share" type="button" aria-label="Copy link to this property" title="Copy link">${ICON.link}</button>`;
    $("#detail-inquire").onclick = () => startInquiry(x);
    $("#detail-share").onclick = async () => {
      const url = `${location.origin}${location.pathname}#property=${encodeURIComponent(x.id)}`;
      try {
        await navigator.clipboard.writeText(url);
        window.llUI.toast("Link copied");
      } catch {
        window.llUI.toast(url);
      }
    };

    $("#detail-content").scrollTop = 0;
    panel.classList.add("open");
    panel.setAttribute("aria-hidden", "false");
    $("#detail-backdrop").classList.add("open");
    document.body.style.overflow = "hidden";
    history.replaceState(null, "", "#property=" + encodeURIComponent(x.id));
    $("#close-details").focus({ preventScroll: true });

    documentsHTML(x).then((html) => {
      const slot = $("#detail-docs");
      if (slot && panel.classList.contains("open")) slot.innerHTML = html;
    });
  }

  function closeDetails() {
    $("#detail-panel").classList.remove("open");
    $("#detail-panel").setAttribute("aria-hidden", "true");
    $("#detail-backdrop").classList.remove("open");
    document.body.style.overflow = "";
    if (location.hash.startsWith("#property=")) history.replaceState(null, "", location.pathname + location.search);
    lastFocus?.focus?.({ preventScroll: true });
  }

  async function startInquiry(x) {
    if (state.sample) return window.llUI.toast("These are sample listings. Real listings accept inquiries.");
    if (!window.llReady) return window.llUI.toast("Connect Supabase to send inquiries.", "error");
    const params = new URLSearchParams({ listing_id: x.id, listing_title: x.title }).toString();
    const { data } = await sb.auth.getUser();
    if (!data?.user) localStorage.setItem("landlink_return_after_login", `inquiry.html?${params}`);
    location.href = data?.user ? `inquiry.html?${params}` : "login.html";
  }

  /* ------------------------------------------------------------------ boot */
  function bind() {
    const refresh = () => {
      state.page = 1;
      render();
    };
    $("#search-form").addEventListener("submit", (e) => {
      e.preventDefault();
      refresh();
      $("#listings").scrollIntoView({ behavior: "smooth" });
    });
    ["#search-input", "#land-filter", "#size-filter"].forEach((s) => {
      $(s).addEventListener("input", refresh);
      $(s).addEventListener("change", refresh);
    });
    $("#sort-select").addEventListener("change", (e) => {
      state.sort = e.target.value;
      refresh();
    });
    $("#kind-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-kind]");
      if (!b) return;
      state.kind = b.dataset.kind;
      $("#kind-tabs")
        .querySelectorAll("button")
        .forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      refresh();
    });
    $("#reset-filters").addEventListener("click", () => {
      state.kind = "";
      $("#search-input").value = "";
      $("#land-filter").value = "";
      $("#size-filter").value = "";
      $("#kind-tabs").querySelectorAll("button").forEach((x, i) => x.setAttribute("aria-pressed", String(i === 0)));
      refresh();
    });
    $("#property-grid").addEventListener("click", (e) => {
      if (e.target.closest("[data-stop]")) return;
      const c = e.target.closest("[data-id]");
      if (c) openDetails(c.dataset.id);
    });
    $("#property-grid").addEventListener("keydown", (e) => {
      if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-id]")) {
        e.preventDefault();
        openDetails(e.target.dataset.id);
      }
    });
    $("#pagination").addEventListener("click", (e) => {
      const b = e.target.closest("[data-page]");
      if (!b || b.disabled) return;
      state.page = Number(b.dataset.page);
      render();
      $("#listings").scrollIntoView({ behavior: "smooth" });
    });
    $("#close-details").addEventListener("click", closeDetails);
    $("#detail-backdrop").addEventListener("click", closeDetails);
    document.addEventListener("keydown", (e) => e.key === "Escape" && closeDetails());
    window.addEventListener("hashchange", openFromHash);
  }

  function openFromHash() {
    const m = location.hash.match(/^#property=(.+)$/);
    if (m) openDetails(decodeURIComponent(m[1]));
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    await load();
    render();
    renderStats();
    renderAgents();
    openFromHash();
  });
})();
