/* LandLink agent portal.
   An agent sees only: their agent profile, listings assigned to them, and inquiries on those
   listings (all enforced by RLS in supabase/migrations/005_agent_portal.sql). */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => window.llEscape(s);
  const money = (n) => window.llMoney(n);
  const KIND = { sale: "For sale", lease: "For lease", rent: "For rent" };
  const PERIOD = { month: "/ month", year: "/ year", "sqm-month": "/ sqm / month", "sqm-year": "/ sqm / year" };
  const toast = (m, err) => window.llShell?.toast(m, err);

  let me = null;
  let listings = [];
  let inquiries = [];
  let userId = null;

  const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric", year: "numeric" }) : "");
  const empty = (msg) => `<div class="dl-empty">${esc(msg)}</div>`;
  const priceLabel = (x) => {
    const suffix = x.listing_kind === "rent" ? "/ month" : x.listing_kind === "lease" ? PERIOD[x.details?.lease_rate_period] || "/ month" : "";
    return `${money(x.price)} ${suffix}`.trim();
  };
  const mapsLink = (x) => {
    const raw = String(x.map_url || "").trim();
    if (/^https:\/\/(www\.)?(google\.[^/]+\/maps|maps\.app\.goo\.gl|goo\.gl\/maps)/i.test(raw)) return raw;
    return "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(x.location || x.title || "Davao City");
  };

  /* ------------------------------------------------------------------ data */
  async function load() {
    const { data: agent, error } = await sb.from("agents").select("*").eq("user_id", userId).maybeSingle();
    if (error) throw error;
    me = agent;
    if (!me) return false;

    const { data: l, error: le } = await sb.from("listings").select("*").eq("agent_id", me.id).order("created_at", { ascending: false });
    if (le) throw le;
    listings = l || [];

    inquiries = [];
    if (listings.length) {
      const { data: q, error: qe } = await sb
        .from("inquiries")
        .select("*, listings(title, location)")
        .in("listing_id", listings.map((x) => x.id))
        .order("created_at", { ascending: false });
      if (qe) throw qe;
      inquiries = q || [];
    }
    return true;
  }

  /* ------------------------------------------------------------------ render */
  function listingCard(x) {
    const inq = inquiries.filter((q) => q.listing_id === x.id);
    const fresh = inq.filter((q) => q.status === "new").length;
    const img = x.image_url ? `<img src="${esc(x.image_url)}" alt="${esc(x.title)}" loading="lazy">` : "";
    return `<article class="member-item">
      ${img}
      <span class="status-pill" data-status="${esc(x.status)}">${esc(x.status)}</span>
      <h3>${esc(x.title)}</h3>
      <p>${esc(x.location)}</p>
      <small>${esc(KIND[x.listing_kind] || x.listing_kind)} · ${esc(x.land_type || "Land")} · ${Number(x.area_sqm || 0).toLocaleString()} sqm</small>
      <strong>${esc(priceLabel(x))}</strong>
      <small>${inq.length} inquir${inq.length === 1 ? "y" : "ies"}${fresh ? ` · ${fresh} new` : ""}${x.status !== "approved" ? " · not public yet" : ""}</small>
      <div class="actions">
        ${x.status === "approved" ? `<a class="button secondary" href="index.html#property=${encodeURIComponent(x.id)}" target="_blank" rel="noopener">View on site</a>` : ""}
        <a class="button secondary" href="${esc(mapsLink(x))}" target="_blank" rel="noopener noreferrer">Map</a>
      </div>
    </article>`;
  }

  function inquiryCard(q) {
    const next = q.status === "new" ? ["replied", "Mark replied"] : q.status === "replied" ? ["closed", "Close"] : null;
    return `<article class="member-item" data-id="${esc(q.id)}">
      <span class="status-pill" data-status="${esc(q.status)}">${esc(q.status)}</span>
      <h3>${esc(q.subject)}</h3>
      <small>${esc(q.name)} · <a href="mailto:${esc(q.email)}">${esc(q.email)}</a>${q.phone ? ` · <a href="tel:${esc(String(q.phone).replace(/[^\d+]/g, ""))}">${esc(q.phone)}</a>` : ""}</small>
      <p>${esc(q.message)}</p>
      <small>${q.listings ? `Re: ${esc(q.listings.title)} · ` : ""}${esc(fmtDate(q.created_at))}</small>
      <div class="actions">
        <button type="button" class="dl-primary" data-act="reply">Reply</button>
        ${next ? `<button type="button" class="secondary" data-act="status" data-next="${next[0]}">${next[1]}</button>` : ""}
      </div>
    </article>`;
  }

  function render() {
    const live = listings.filter((x) => x.status === "approved").length;
    const pending = listings.filter((x) => x.status === "pending").length;
    const fresh = inquiries.filter((q) => q.status === "new").length;

    $("#welcome").textContent = `Hello, ${(me.full_name || "Agent").split(" ")[0]}`;
    $("#c-all").textContent = listings.length;
    $("#c-live").textContent = live;
    $("#c-pending").textContent = pending;
    $("#c-inq").textContent = inquiries.length;
    $("#c-new").textContent = fresh;

    const setBadge = (id, n) => {
      const el = $(id);
      el.textContent = n;
      el.hidden = !n;
    };
    setBadge("#nav-listing-count", listings.length);
    setBadge("#nav-new-count", fresh);

    $("#listing-results").innerHTML = listings.length ? listings.map(listingCard).join("") : empty("No properties are assigned to you yet. The administrator assigns listings to agents.");
    $("#preview-listings").innerHTML = listings.length ? listings.slice(0, 2).map(listingCard).join("") : empty("Nothing assigned yet.");
    $("#inquiry-results").innerHTML = inquiries.length ? inquiries.map(inquiryCard).join("") : empty("No inquiries yet. They will appear here when someone asks about one of your properties.");
    $("#preview-inquiries").innerHTML = inquiries.length ? inquiries.slice(0, 3).map(inquiryCard).join("") : empty("No inquiries yet.");

    const f = $("#profile-form");
    for (const k of ["full_name", "license_no", "title", "phone", "email", "languages", "service_areas", "bio"]) f.elements[k].value = me[k] || "";
    window.llShell?.fillUser({ full_name: me.full_name, email: me.email }, me.photo_url);
  }

  /* ------------------------------------------------------------------ actions */
  function openChat(id) {
    const w = 520, h = 680;
    const popup = window.open(
      "reply.html?inquiry_id=" + encodeURIComponent(id),
      "landlink_reply_" + id,
      `width=${w},height=${h},left=${(screen.width - w) / 2},top=${(screen.height - h) / 2},scrollbars=yes,resizable=yes`,
    );
    if (!popup) toast("Pop-up blocked. Please allow pop-ups for this site.", true);
    else popup.focus();
  }

  async function onInquiryClick(e) {
    const btn = e.target.closest("[data-act]");
    if (!btn) return;
    const id = btn.closest("[data-id]").dataset.id;
    if (btn.dataset.act === "reply") return openChat(id);
    btn.disabled = true;
    const { error } = await sb.from("inquiries").update({ status: btn.dataset.next }).eq("id", id);
    if (error) {
      btn.disabled = false;
      return toast(error.message, true);
    }
    const q = inquiries.find((x) => x.id === id);
    if (q) q.status = btn.dataset.next;
    render();
    toast("Inquiry updated");
  }

  async function saveProfile(e) {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button[type=submit]");
    btn.disabled = true;
    $("#profile-status").textContent = "Saving…";
    try {
      const v = {
        title: f.elements.title.value.trim() || "Property Agent",
        phone: f.elements.phone.value.trim() || null,
        email: f.elements.email.value.trim() || null,
        languages: f.elements.languages.value.trim() || null,
        service_areas: f.elements.service_areas.value.trim() || null,
        bio: f.elements.bio.value.trim() || null,
      };
      const file = f.elements.photo.files[0];
      if (file) {
        if (file.size > 8 * 1024 * 1024) throw Error("Photo must be 8 MB or smaller.");
        const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
        const path = `${userId}/agent-${crypto.randomUUID()}.${ext}`;
        const up = await sb.storage.from("property-images").upload(path, file, { upsert: false, contentType: file.type });
        if (up.error) throw up.error;
        v.photo_url = sb.storage.from("property-images").getPublicUrl(path).data.publicUrl;
      }
      const { error } = await sb.from("agents").update(v).eq("id", me.id);
      if (error) throw error;
      me = { ...me, ...v };
      f.elements.photo.value = "";
      render();
      $("#profile-status").textContent = "";
      toast("Profile saved");
    } catch (err) {
      $("#profile-status").textContent = err.message;
      toast(err.message, true);
    } finally {
      btn.disabled = false;
    }
  }

  /* ------------------------------------------------------------------ boot */
  document.addEventListener("DOMContentLoaded", async () => {
    document.body.classList.remove("auth-loading");
    if (!window.llReady) return toast("Connect Supabase first (assets/js/core/config.js).", true);

    const auth = await window.llGuard({ approved: true });
    if (!auth) return;
    userId = auth.user.id;
    window.llShell?.fillUser(auth.profile);

    // Route each role to its own workspace.
    if (auth.profile.role === "admin") return location.replace("admin.html");
    if (auth.profile.role !== "agent") return location.replace("dashboard.html");

    try {
      const linked = await load();
      if (!linked) {
        document.querySelectorAll("[data-view]").forEach((v) => (v.hidden = true));
        $("#agent-unlinked").hidden = false;
        window.addEventListener("hashchange", () => document.querySelectorAll("[data-view]").forEach((v) => (v.hidden = true)));
        return;
      }
      render();
      $("#inquiry-results").addEventListener("click", onInquiryClick);
      $("#preview-inquiries").addEventListener("click", onInquiryClick);
      $("#profile-form").addEventListener("submit", saveProfile);
    } catch (err) {
      console.error(err);
      toast(/agents|my_agent_id|column/i.test(err.message) ? "Agent portal needs migration 005_agent_portal.sql." : err.message, true);
    }
  });
})();
