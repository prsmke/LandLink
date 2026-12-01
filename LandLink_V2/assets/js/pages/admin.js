(() => {
  const $ = (s) => document.querySelector(s);
  let profiles = [],
    listings = [],
    inquiries = [],
    listingDocs = {},
    agents = [],
    apps = [],
    adminId = null;
  let listingsPage = 1;
  const ADMIN_LISTINGS_PER_PAGE = 10;
  const say = (t) => window.$t("#admin-status", t);
  const DOC_CATEGORIES_ADMIN = [
    { id: "tct", label: "Transfer Certificate of Title (TCT)" },
    { id: "oct", label: "Original Certificate of Title (OCT)" },
    { id: "certified-copy", label: "Certified True Copy of Title" },
    { id: "deed-sale", label: "Deed of Absolute Sale" },
    { id: "spa", label: "Special Power of Attorney (SPA)" },
    { id: "tax-declaration", label: "Tax Declaration" },
    { id: "tax-clearance", label: "Real Property Tax Clearance" },
    { id: "tax-receipt", label: "Real Property Tax Payment Receipt" },
    { id: "survey-plan", label: "Approved Survey Plan / Lot Plan" },
    { id: "zoning-cert", label: "Zoning Certification" },
    { id: "denr-cert", label: "DENR Certification" },
    { id: "dar-clearance", label: "DAR Clearance" },
    { id: "right-of-way", label: "Right-of-Way Documents" },
    { id: "extrajudicial", label: "Extrajudicial Settlement of Estate" },
    { id: "other", label: "Other Supporting Legal Documents" },
  ];
  /**
   * Open the chat-messenger popup for replying to an inquiry.
   */
  function openChatPopup(inquiryId) {
    const url = "reply.html?inquiry_id=" + encodeURIComponent(inquiryId);
    const w = 520, h = 680;
    const left = (window.innerWidth - w) / 2;
    const top = (window.innerHeight - h) / 2;
    const popup = window.open(
      url,
      "landlink_reply_" + inquiryId,
      "width=" + w + ",height=" + h + ",left=" + left + ",top=" + top +
      ",menubar=no,toolbar=no,location=no,status=no,scrollbars=yes,resizable=yes",
    );
    if (!popup) {
      alert("Pop-up blocked. Please allow pop-ups for this site.");
      return;
    }
    popup.focus();
  }
  async function load() {
    const [u, l, q, d, ag, ap] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }),
      sb
        .from("listings")
        .select("*,profiles(full_name,email)")
        .order("created_at", { ascending: false }),
      sb
        .from("inquiries")
        .select("*, listings(title, location, owner_id)")
        .order("created_at", { ascending: false }),
      sb.from("property_documents").select("*").order("created_at", { ascending: false }),
      sb.from("agents").select("*").order("full_name"),
      sb.from("agent_applications").select("*").eq("status", "pending").order("created_at", { ascending: true }),
    ]);
    apps = ap.error ? [] : ap.data || [];
    agents = ag.error ? [] : ag.data || [];
    if (ag.error) say("Agents table not found. Run supabase/migrations/004_agents.sql.");
    for (const r of [u, l, q]) if (r.error) throw r.error;
    profiles = u.data;
    listings = l.data;
    inquiries = q.data;
    listingDocs = {};
    if (!d.error && d.data) {
      for (const doc of d.data) {
        if (!listingDocs[doc.listing_id]) listingDocs[doc.listing_id] = [];
        listingDocs[doc.listing_id].push(doc);
      }
    }
    window.$t("#s-users", profiles.length);
    window.$t(
      "#s-pusers",
      profiles.filter((x) => x.account_status === "pending").length,
    );
    window.$t("#s-listings", listings.length);
    window.$t(
      "#s-plistings",
      listings.filter((x) => x.status === "pending").length,
    );
    window.$t("#s-inquiries", inquiries.length);
    window.$t(
      "#s-pinquiries",
      inquiries.filter((x) => x.status === "new").length,
    );
    $("#users-body").innerHTML = profiles
      .map(
        (p) =>
          `<tr><td><strong>${llEscape(p.full_name || "—")}</strong><br><small>${llEscape(p.id)}</small></td><td>${p.avatar_url ? `<img src="${llEscape(p.avatar_url)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid #e2d7c4">` : `<div style="width:36px;height:36px;border-radius:50%;background:#f4eee3;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#5f6b60">${(p.full_name||"?").split(" ").map(n=>n[0]).join("").toUpperCase().slice(0,2)}</div>`}</td><td>${llEscape(p.email || "")}<br>${llEscape(p.phone || "")}</td><td>${llEscape(p.country || "—")}<br>${llEscape(p.city_state || "—")} ${llEscape(p.postal_code || "")}</td><td>${llEscape(p.tax_id || "—")}</td><td>${llEscape(p.account_type || "buyer")}<br><span class="tag">${llEscape(p.role)}</span></td><td><span class="status-pill" data-status="${llEscape(p.account_status)}">${llEscape(p.account_status)}</span></td><td>${p.role === "admin" ? "Admin account" : `<button class="button mini" data-user-action="approve" data-id="${p.id}">Approve</button><button class="button secondary mini" data-user-action="reject" data-id="${p.id}">Reject</button><button class="button secondary mini" data-user-action="edit" data-id="${p.id}">Edit</button><button class="button danger mini" data-user-action="delete" data-id="${p.id}">Remove user</button>`}</td></tr>`,
      )
      .join("");
    const totalListingsPages = Math.ceil(listings.length / ADMIN_LISTINGS_PER_PAGE);
    const start = (listingsPage - 1) * ADMIN_LISTINGS_PER_PAGE;
    const pageListings = listings.slice(start, start + ADMIN_LISTINGS_PER_PAGE);
    $("#listings-body").innerHTML = pageListings
      .map(
        (x) => {
          const docs = listingDocs[x.id] || [];
          const docCount = docs.length;
          return `<tr><td><strong>${llEscape(x.title)}</strong><br>${llEscape(x.location)}<br><small>${llEscape(x.listing_kind)} · ${llEscape(x.land_type)}</small><br><small>Agent: ${llEscape(agents.find((a) => a.id === x.agent_id)?.full_name || "None assigned")}</small></td><td>${llEscape(x.profiles?.full_name || x.owner_id)}</td><td>${llMoney(x.price)}</td><td><span class="status-pill" data-status="${llEscape(x.status)}">${llEscape(x.status)}</span></td><td style="vertical-align:middle"><span class="tag">${docCount} doc${docCount !== 1 ? 's' : ''}</span><br><button class="button secondary mini" data-list-action="view-docs" data-id="${x.id}" style="margin-top:6px">${docCount ? "View" : "None"}</button></td><td><button class="button mini" data-list-action="approve" data-id="${x.id}">Approve</button><button class="button secondary mini" data-list-action="reject" data-id="${x.id}">Reject</button><button class="button secondary mini" data-list-action="edit" data-id="${x.id}">Edit</button><button class="button danger mini" data-list-action="delete" data-id="${x.id}">Delete</button></td></tr>`;
        },
      )
      .join("");
    renderAdminListingsPagination(totalListingsPages);
    renderAgentsTable();
    renderApps();
    $("#inquiries-body").innerHTML = inquiries
      .map((x) => {
        const statusClass = x.status === "new" ? "tag" : x.status === "replied" ? "tag" : "tag";
        const statusLabel = x.status === "new" ? "New" : x.status === "replied" ? "Replied" : x.status;
        const nextStatus = x.status === "new" ? "replied" : x.status === "replied" ? "closed" : "";
        const nextLabel = x.status === "new" ? "Mark Replied" : x.status === "replied" ? "Close" : "";
        return `<tr>
          <td>${llEscape(x.name)}<br>${llEscape(x.email)}<br>${llEscape(x.phone || "")}</td>
          <td>${llEscape(x.subject)}${x.listings ? `<br><small>Property: ${llEscape(x.listings.title)} (${llEscape(x.listings.location)})</small>` : ""}</td>
          <td>${llEscape(x.message)}</td>
          <td>${new Date(x.created_at).toLocaleString()}</td>
          <td><span class="status-pill" data-status="${llEscape(x.status)}">${llEscape(statusLabel)}</span></td>
          <td>
            ${nextStatus ? `<button class="button mini" data-inquiry-action="status" data-id="${x.id}" data-next-status="${nextStatus}">${nextLabel}</button>` : ""}
            <button class="button secondary mini" data-inquiry-action="reply" data-id="${x.id}">Reply</button>
            <button class="button danger mini" data-inquiry-action="delete" data-id="${x.id}">Delete</button>
          </td>
        </tr>`;
      })
      .join("");
  }
  async function update(table, id, values) {
    const { error } = await sb.from(table).update(values).eq("id", id);
    if (error) throw error;
  }

  function renderAdminListingsPagination(totalPages) {
    const pagination = $("#admin-listings-pagination");
    if (listings.length <= ADMIN_LISTINGS_PER_PAGE) {
      pagination.innerHTML = "";
      pagination.hidden = true;
      return;
    }
    pagination.hidden = false;
    const buttons = [];
    const isMobile = window.innerWidth < 768;
    const pageWindow = isMobile ? 1 : 2;

    buttons.push(
      `<button class="pagination-btn" data-page="${listingsPage - 1}" ${
        listingsPage === 1 ? "disabled" : ""
      }>Prev</button>`,
    );

    let startPage = Math.max(1, listingsPage - pageWindow);
    let endPage = Math.min(totalPages, startPage + pageWindow * 2);
    if (endPage - startPage < pageWindow * 2) {
      startPage = Math.max(1, endPage - pageWindow * 2);
    }

    for (let i = startPage; i <= endPage; i++) {
      buttons.push(
        `<button class="pagination-btn${i === listingsPage ? " active" : ""}" data-page="${i}">${i}</button>`,
      );
    }

    buttons.push(
      `<button class="pagination-btn" data-page="${listingsPage + 1}" ${
        listingsPage === totalPages ? "disabled" : ""
      }>Next</button>`,
    );

    pagination.innerHTML = buttons.join("");
    pagination.onclick = (e) => {
      const btn = e.target.closest("[data-page]");
      if (!btn || btn.disabled) return;
      const newPage = Number(btn.dataset.page);
      if (newPage < 1 || newPage > totalPages || newPage === listingsPage)
        return;
      listingsPage = newPage;
      load();
    };
  }
  const extraFields = {
    sale: `<h3>Sale Details</h3><label>Legal status<select name="legal_status"><option value="">Select</option><option>Clean</option><option>Slight issue</option></select></label><label>Title type<select name="title_type"><option value="">Select</option><option>Clean title</option><option>Tax declaration</option><option>In process</option></select></label><label>Payment reference<select name="payment_reference"><option value="">Select</option><option>Full cash</option><option>Bank financing</option><option>Owner financing</option><option>Installment plan</option></select></label>`,
    lease: `<h3>Lease Details</h3><label>Minimum lease duration<input name="lease_min_duration" type="number" min="1" placeholder="e.g. 12 months" required></label><label>Maximum lease duration<input name="lease_max_duration" type="number" min="1" placeholder="e.g. 60 months" required></label><label>Lease rate (PHP)<input name="lease_rate" type="number" min="0" required></label><label>Rate period<select name="lease_rate_period"><option>month</option><option>year</option><option>sqm-month</option><option>sqm-year</option></select></label><label>Payment terms<input name="lease_payment" placeholder="e.g. Monthly, quarterly, annual" required></label><label>Permitted land use<input name="permitted_land_use" placeholder="e.g. Agriculture, warehouse, commercial" required></label><label>Can tenant build?<select name="tenant_can_build"><option value="">Select</option><option>Yes</option><option>No</option><option>Negotiable</option></select></label><label>Construction type<select name="construction_type"><option value="">Select</option><option>Temporary structures only</option><option>Permanent construction allowed</option><option>No construction allowed</option><option>Subject to owner approval</option></select></label><label>Security deposit (PHP)<input name="security_deposit" type="number" min="0" required></label><label>Advance lease (PHP)<input name="advance_lease" type="number" min="0" required></label>`,
    rent: `<h3>Rental Details</h3><label>Monthly rental rate (PHP)<input name="rental_rate_month" type="number"></label><label>Rental period<input name="rental_period" placeholder="e.g. Monthly, 1 year minimum" required></label><label>Allowed uses<input name="allowed_uses" placeholder="e.g. Parking, storage, commercial" required></label>`,
  };
  function addFields() {
    const k = $("#add-kind").value;
    $("#add-extras").innerHTML = extraFields[k];
  }
  function editFields() {
    const k = $("#edit-kind").value;
    $("#edit-extras").innerHTML = extraFields[k];
    if ($("#edit-kind").value === "sale") {
      const d = $("#edit-listing-form").details || {};
      $("#edit-listing-form").elements["legal_status"].value =
        d.legal_status || "";
      $("#edit-listing-form").elements["title_type"].value = d.title_type || "";
      $("#edit-listing-form").elements["payment_reference"].value =
        d.payment_reference || "";
    }
    if ($("#edit-kind").value === "lease") {
      const d = $("#edit-listing-form").details || {};
      $("#edit-listing-form").elements["lease_min_duration"].value =
        d.lease_min_duration || "";
      $("#edit-listing-form").elements["lease_max_duration"].value =
        d.lease_max_duration || "";
      $("#edit-listing-form").elements["lease_rate"].value = d.lease_rate || "";
      $("#edit-listing-form").elements["lease_rate_period"].value =
        d.lease_rate_period || "";
      $("#edit-listing-form").elements["lease_payment"].value =
        d.lease_payment || "";
      $("#edit-listing-form").elements["permitted_land_use"].value =
        d.permitted_land_use || "";
      $("#edit-listing-form").elements["tenant_can_build"].value =
        d.tenant_can_build || "";
      $("#edit-listing-form").elements["construction_type"].value =
        d.construction_type || "";
      $("#edit-listing-form").elements["security_deposit"].value =
        d.security_deposit || "";
      $("#edit-listing-form").elements["advance_lease"].value =
        d.advance_lease || "";
    }
    if ($("#edit-kind").value === "rent") {
      const d = $("#edit-listing-form").details || {};
      $("#edit-listing-form").elements["rental_rate_month"].value =
        d.rental_rate_month || "";
      $("#edit-listing-form").elements["rental_period"].value =
        d.rental_period || "";
      $("#edit-listing-form").elements["allowed_uses"].value =
        d.allowed_uses || "";
    }
  }
  async function addUpload(file) {
    if (!file) return null;
    if (file.size > 8 * 1024 * 1024)
      throw Error("Image must be 8 MB or smaller.");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase(),
      path = `${adminId}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage
      .from("property-images")
      .upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return sb.storage.from("property-images").getPublicUrl(path).data.publicUrl;
  }
  function fillAgentSelects(selected = "") {
    const opts =
      '<option value="">No agent (LandLink desk)</option>' +
      agents
        .map((a) => `<option value="${a.id}"${a.id === selected ? " selected" : ""}>${llEscape(a.full_name)}${a.active ? "" : " (hidden)"}</option>`)
        .join("");
    document.querySelectorAll(".agent-select").forEach((el) => (el.innerHTML = opts));
  }
  window.openAddListingModal = () => {
    const modal = $("#add-listing-modal"),
      ownerSel = $("[name=owner_id]");
    ownerSel.innerHTML = profiles
      .map(
        (p) =>
          `<option value="${p.id}">${llEscape(p.full_name || "—")} (${llEscape(p.email || "")})</option>`,
      )
      .join("");
    modal.classList.add("open");
    $("#add-listing-form").reset();
    fillAgentSelects();
    addFields();
    window.$t("#add-listing-status", "");
  };
  window.closeAddListingModal = () => {
    $("#add-listing-modal").classList.remove("open");
  };
  window.openEditListingModal = (x) => {
    const f = $("#edit-listing-form");
    f.elements["id"].value = x.id;
    f.elements["title"].value = x.title || "";
    f.elements["location"].value = x.location || "";
    f.elements["map_url"].value = x.map_url || "";
    f.elements["price"].value = x.price || "";
    f.elements["area_sqm"].value = x.area_sqm || "";
    f.elements["listing_kind"].value = x.listing_kind || "sale";
    f.elements["land_type"].value = x.land_type || "Residential";
    f.elements["description"].value = x.description || "";
    f.elements["status"].value = x.status || "pending";
    fillAgentSelects(x.agent_id || "");
    editFields();
    const d = x.details || {};
    for (const [k, v] of Object.entries(d)) {
      const el = f.elements[k];
      if (el) el.value = el.type === "number" ? parseFloat(v) || "" : v;
    }
    $("#edit-listing-modal").classList.add("open");
    const cur = $("#edit-current-image"),
      curImg = $("#edit-current-img");
    if (cur && curImg) {
      if (x.image_url) {
        cur.style.display = "";
        curImg.src = x.image_url;
      } else {
        cur.style.display = "none";
      }
    }
    window.$t("#edit-listing-status", "");
  };
  window.closeEditListingModal = () => {
    $("#edit-listing-modal").classList.remove("open");
  };
  window.openEditUserModal = (p) => {
    const f = $("#edit-user-form");
    f.elements["id"].value = p.id;
    f.elements["full_name"].value = p.full_name || "";
    f.elements["email"].value = p.email || "";
    f.elements["phone"].value = p.phone || "";
    f.elements["account_type"].value = p.account_type || "buyer";
    f.elements["role"].value = p.role || "user";
    f.elements["account_status"].value = p.account_status || "pending";
    $("#edit-user-modal").classList.add("open");
    window.$t("#edit-user-status", "");
  };
  window.closeEditUserModal = () => {
    $("#edit-user-modal").classList.remove("open");
  };
  /* ---------------------------- Agents ---------------------------- */
  function renderAgentsTable() {
    const body = $("#agents-body");
    if (!body) return;
    body.innerHTML = agents.length
      ? agents
          .map((a) => {
            const n = listings.filter((x) => x.agent_id === a.id).length;
            const init = (a.full_name || "?").split(" ").map((p) => p[0]).join("").slice(0, 2).toUpperCase();
            const pic = a.photo_url
              ? `<img src="${llEscape(a.photo_url)}" alt="" style="width:40px;height:40px;border-radius:50%;object-fit:cover;border:1px solid #e2d7c4">`
              : `<div style="width:40px;height:40px;border-radius:50%;background:#f1e9dc;color:#022418;display:flex;align-items:center;justify-content:center;font-weight:700;font-size:13px">${llEscape(init)}</div>`;
            return `<tr><td><div style="display:flex;align-items:center;gap:10px">${pic}<div><strong>${llEscape(a.full_name)}</strong><br><small>${llEscape(a.title || "")}${a.license_no ? " · " + llEscape(a.license_no) : ""}</small></div></div></td><td>${llEscape(a.email || "—")}<br>${llEscape(a.phone || "")}</td><td>${llEscape(a.service_areas || "—")}<br><small>${a.user_id ? "Portal: " + llEscape(profiles.find((u) => u.id === a.user_id)?.email || "linked") : "No portal login"}</small></td><td>${n}</td><td><span class="tag">${a.active ? "Active" : "Hidden"}</span></td><td><button class="button secondary mini" data-agent-action="edit" data-id="${a.id}">Edit</button><button class="button danger mini" data-agent-action="delete" data-id="${a.id}">Delete</button></td></tr>`;
          })
          .join("")
      : '<tr><td colspan="6" style="text-align:center;color:#5f6b60;padding:24px">No agents yet. Add one to assign them to listings.</td></tr>';
  }
  async function uploadAgentPhoto(file) {
    if (!file || !file.size) return null;
    if (file.size > 8 * 1024 * 1024) throw Error("Photo must be 8 MB or smaller.");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase();
    const path = `${adminId}/agents/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage.from("property-images").upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return sb.storage.from("property-images").getPublicUrl(path).data.publicUrl;
  }
  window.openAgentModal = (a) => {
    const f = $("#agent-form");
    f.reset();
    $("#agent-modal-title").textContent = a ? "Edit Agent" : "Add Agent";
    f.elements["id"].value = a?.id || "";
    for (const k of ["full_name", "title", "phone", "email", "license_no", "languages", "service_areas", "bio"]) f.elements[k].value = a?.[k] || "";
    f.elements["active"].value = String(a ? a.active : true);
    f.elements["login_email"].value = (a?.user_id && profiles.find((u) => u.id === a.user_id)?.email) || "";
    window.$t("#agent-status", "");
    $("#agent-modal").classList.add("open");
  };
  window.closeAgentModal = () => $("#agent-modal").classList.remove("open");
  function bindAgents() {
    const modal = $("#agent-modal");
    modal.querySelector(".modal-content").onclick = (e) => e.stopPropagation();
    modal.onclick = closeAgentModal;
    $("#agent-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      window.$t("#agent-status", "Saving…");
      try {
        const f = new FormData(e.target);
        const id = f.get("id");
        const v = {
          full_name: String(f.get("full_name")).trim(),
          title: String(f.get("title") || "").trim() || "Property Agent",
          phone: f.get("phone") || null,
          email: f.get("email") || null,
          license_no: f.get("license_no") || null,
          languages: f.get("languages") || null,
          service_areas: f.get("service_areas") || null,
          bio: f.get("bio") || null,
          active: f.get("active") === "true",
          updated_at: new Date().toISOString(),
        };
        const photo = await uploadAgentPhoto(f.get("photo"));
        if (photo) v.photo_url = photo;

        // Optional portal login: link this agent to a registered account.
        const prev = id ? agents.find((x) => x.id === id) : null;
        const email = String(f.get("login_email") || "").trim().toLowerCase();
        let linked = null;
        if (email) {
          linked = profiles.find((u) => (u.email || "").toLowerCase() === email);
          if (!linked) throw Error("No registered account uses that email. The person must sign up first.");
          if (linked.role === "admin") throw Error("Administrator accounts cannot be linked as agents.");
        }
        v.user_id = linked ? linked.id : null;

        const { error } = id ? await sb.from("agents").update(v).eq("id", id) : await sb.from("agents").insert(v);
        if (error) throw error.code === "23505" ? Error("That account is already linked to another agent.") : error;
        if (linked) {
          const { error: pe } = await sb.from("profiles").update({ role: "agent", account_status: "approved" }).eq("id", linked.id);
          if (pe) throw pe;
        }
        // Un-link: the previous account loses portal access.
        if (prev?.user_id && prev.user_id !== (linked && linked.id)) {
          const old = profiles.find((u) => u.id === prev.user_id);
          if (old && old.role === "agent") await sb.from("profiles").update({ role: "user" }).eq("id", old.id);
        }
        closeAgentModal();
        say(id ? "Agent updated." : "Agent added.");
        await load();
      } catch (err) {
        window.$t("#agent-status", err.message);
      } finally {
        btn.disabled = false;
      }
    });
    $("#agents-body").addEventListener("click", async (e) => {
      const b = e.target.closest("[data-agent-action]");
      if (!b) return;
      const a = agents.find((x) => x.id === b.dataset.id);
      if (b.dataset.agentAction === "edit") return openAgentModal(a);
      const n = listings.filter((x) => x.agent_id === a.id).length;
      if (!confirm(`Delete ${a.full_name}?${n ? ` ${n} listing(s) will be left without an agent.` : ""} This cannot be undone.`)) return;
      try {
        const { error } = await sb.from("agents").delete().eq("id", a.id);
        if (error) throw error;
        const old = a.user_id && profiles.find((u) => u.id === a.user_id);
        if (old && old.role === "agent") await sb.from("profiles").update({ role: "user" }).eq("id", old.id);
        say("Agent deleted.");
        await load();
      } catch (err) {
        say(err.message);
      }
    });
  }

  /* ---------------------------- Agent applications ---------------------------- */
  function renderApps() {
    const body = $("#apps-body");
    if (!body) return;
    const n = apps.length;
    window.$t("#apps-count", `${n} pending`);
    const badge = $("#nav-apps-count");
    if (badge) { badge.textContent = n; badge.hidden = !n; }
    body.innerHTML = n
      ? apps
          .map((a) => `<tr>
            <td><strong>${llEscape(a.full_name || "—")}</strong><br><small>${llEscape(a.email || "")}${a.phone ? "<br>" + llEscape(a.phone) : ""}</small>${a.bio ? `<span class="apps-bio">${llEscape(a.bio)}</span>` : ""}</td>
            <td>${llEscape(a.license_no || "—")}</td>
            <td>${llEscape(a.service_areas || "—")}<br><small>${llEscape(a.languages || "")}</small></td>
            <td>${a.experience_years != null ? llEscape(a.experience_years) + " yr" + (a.experience_years === 1 ? "" : "s") : "—"}</td>
            <td>${new Date(a.created_at).toLocaleDateString()}</td>
            <td><button class="button mini" data-app-action="approve" data-id="${a.id}">Approve</button><button class="button danger mini" data-app-action="reject" data-id="${a.id}">Reject</button></td>
          </tr>`)
          .join("")
      : '<tr><td colspan="6" style="text-align:center;color:#5f6b60;padding:20px">No pending applications.</td></tr>';
  }
  function bindApps() {
    $("#apps-body")?.addEventListener("click", async (e) => {
      const b = e.target.closest("[data-app-action]");
      if (!b) return;
      const a = apps.find((x) => x.id === b.dataset.id);
      if (!a) return;
      try {
        if (b.dataset.appAction === "approve") {
          if (!confirm(`Approve ${a.full_name || a.email} as an agent? They will get an agent profile and access to the agent portal.`)) return;
          b.disabled = true;
          const { error } = await sb.rpc("admin_approve_agent", { p_application: a.id });
          if (error) throw error;
          say(`${a.full_name || "Applicant"} is now an agent.`);
        } else {
          const note = prompt(`Reject ${a.full_name || a.email}'s application? Optional note (kept for your records):`, "");
          if (note === null) return;
          b.disabled = true;
          const { error } = await sb.rpc("admin_reject_agent", { p_application: a.id, p_note: note });
          if (error) throw error;
          say("Application rejected. The person keeps a regular member account.");
        }
        await load();
      } catch (err) {
        b.disabled = false;
        say(err.message);
      }
    });
  }

  document.addEventListener("DOMContentLoaded", async () => {
    if (!llReady) {
      alert("Configure Supabase in assets/js/core/config.js first.");
      return;
    }
    try {
      const s = await llGuard({ admin: true, approved: false });
      if (!s) return;
      adminId = s.user.id;
      await load();
      bindAgents();
      bindApps();
      const addModal = $("#add-listing-modal"),
        addForm = $("#add-listing-form");
      addModal.querySelector(".modal-content").onclick = (e) =>
        e.stopPropagation();
      addModal.onclick = closeAddListingModal;
      $("#add-kind").addEventListener("change", addFields);
      addForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        window.$t("#add-listing-status", "Creating…");
        try {
          const f = new FormData(addForm);
          const file = f.get("photo");
          let image_url = null;
          if (file && file.size) {
            image_url = await addUpload(file);
          }
          const v = {
            owner_id: f.get("owner_id"),
            title: f.get("title"),
            location: f.get("location"),
            map_url: f.get("map_url") || null,
            price: Number(f.get("price")),
            area_sqm: Number(f.get("area_sqm")),
            listing_kind: f.get("listing_kind"),
            land_type: f.get("land_type"),
            description: f.get("description"),
            agent_id: f.get("agent_id") || null,
            image_url,
            status: "approved",
            details: {},
          };
          for (const [k, val] of f.entries())
            if (
              ![
                "owner_id",
                "agent_id",
                "photo",
                "title",
                "location",
                "map_url",
                "price",
                "area_sqm",
                "listing_kind",
                "land_type",
                "description",
              ].includes(k)
            )
              v.details[k] = val;
          const { error } = await sb.from("listings").insert(v);
          if (error) throw error;
          window.$t("#add-listing-status", "Listing created.");
          closeAddListingModal();
          await load();
        } catch (err) {
          window.$t("#add-listing-status", err.message);
        } finally {
          btn.disabled = false;
        }
      });
      const editModal = $("#edit-listing-modal"),
        editForm = $("#edit-listing-form");
      editModal.querySelector(".modal-content").onclick = (e) =>
        e.stopPropagation();
      editModal.onclick = closeEditListingModal;
      $("#edit-kind").addEventListener("change", editFields);
      editForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        window.$t("#edit-listing-status", "Saving…");
        try {
          const f = new FormData(editForm);
          const id = f.get("id");
          const file = f.get("photo");
          let image_url = null;
          if (file && file.size) {
            image_url = await addUpload(file);
          }
          const v = {
            title: f.get("title"),
            location: f.get("location"),
            map_url: f.get("map_url") || null,
            price: Number(f.get("price")),
            area_sqm: Number(f.get("area_sqm")),
            listing_kind: f.get("listing_kind"),
            land_type: f.get("land_type"),
            description: f.get("description"),
            agent_id: f.get("agent_id") || null,
            status: f.get("status"),
            details: {},
          };
          if (image_url) v.image_url = image_url;
          for (const [k, val] of f.entries())
            if (
              ![
                "id",
                "agent_id",
                "photo",
                "title",
                "location",
                "map_url",
                "price",
                "area_sqm",
                "listing_kind",
                "land_type",
                "description",
                "status",
              ].includes(k)
            )
              v.details[k] = val;
          const { error } = await sb.from("listings").update(v).eq("id", id);
          if (error) throw error;
          window.$t("#edit-listing-status", "Listing updated.");
          closeEditListingModal();
          await load();
        } catch (err) {
          window.$t("#edit-listing-status", err.message);
        } finally {
          btn.disabled = false;
        }
      });
      const userModal = $("#edit-user-modal"),
        userForm = $("#edit-user-form");
      userModal.querySelector(".modal-content").onclick = (e) =>
        e.stopPropagation();
      userModal.onclick = closeEditUserModal;
      userForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const btn = e.target.querySelector("button[type=submit]");
        btn.disabled = true;
        window.$t("#edit-user-status", "Saving…");
        try {
          const f = new FormData(userForm);
          const id = f.get("id");
          const v = {
            full_name: f.get("full_name"),
            email: f.get("email"),
            phone: f.get("phone"),
            account_type: f.get("account_type"),
            role: f.get("role"),
            account_status: f.get("account_status"),
          };
          const { error } = await sb.from("profiles").update(v).eq("id", id);
          if (error) throw error;
          window.$t("#edit-user-status", "User updated.");
          closeEditUserModal();
          await load();
        } catch (err) {
          window.$t("#edit-user-status", err.message);
        } finally {
          btn.disabled = false;
        }
      });
      document.querySelectorAll("[data-panel]").forEach(
        (b) =>
          (b.onclick = () => {
            document
              .querySelectorAll("[data-panel]")
              .forEach((x) => x.classList.toggle("active", x === b));
            document
              .querySelectorAll(".panel")
              .forEach((x) =>
                x.classList.toggle("active", x.id === b.dataset.panel),
              );
          }),
      );
      $("#users-body").addEventListener("click", async (e) => {
        const b = e.target.closest("[data-user-action]");
        if (!b) return;
        const p = profiles.find((x) => x.id === b.dataset.id),
          a = b.dataset.userAction;
        try {
          if (a === "approve" || a === "reject")
            await update("profiles", p.id, {
              account_status: a === "approve" ? "approved" : "rejected",
            });
          if (a === "edit") {
            openEditUserModal(p);
            return;
          }
          if (a === "delete") {
            if (
              !confirm(
                `Remove ${p.full_name || p.email || "this user"}? Their account, profile and listings will be permanently removed. This cannot be undone.`,
              )
            )
              return;
            const { error } = await sb.rpc("admin_delete_user", {
              p_user_id: p.id,
            });
            if (error) throw error;
          }
          say(a === "delete" ? "User removed." : "User updated.");
          await load();
        } catch (err) {
          say(err.message);
        }
      });
      $("#listings-body").addEventListener("click", async (e) => {
        const b = e.target.closest("[data-list-action]");
        if (!b) return;
        const x = listings.find((r) => r.id === b.dataset.id),
          a = b.dataset.listAction;
        try {
          if (a === "approve" || a === "reject")
            await update("listings", x.id, {
              status: a === "approve" ? "approved" : "rejected",
            });
          if (a === "delete" && confirm("Permanently delete this listing?")) {
            // Get documents to delete storage files
            const { data: docs } = await sb
              .from("property_documents")
              .select("file_path")
              .eq("listing_id", x.id);
            if (docs?.length) {
              const paths = docs.map((d) => d.file_path).filter(Boolean);
              if (paths.length) {
                await sb.storage.from("property-legal-documents").remove(paths);
              }
            }
            const { error } = await sb.from("listings").delete().eq("id", x.id);
            if (error) throw error;
          }
          if (a === "edit") {
            openEditListingModal(x);
            return;
          }
          if (a === "view-docs") {
            const docs = listingDocs[x.id] || [];
            if (!docs.length) {
              say("No documents for this listing.");
              return;
            }
            async function renderDocsModal() {
              const fresh = await sb
                .from("property_documents")
                .select("*")
                .eq("listing_id", x.id)
                .order("created_at", { ascending: false });
              const currentDocs = fresh.error ? docs : (fresh.data || []);
              const byCategory = {};
              currentDocs.forEach((d) => {
                (byCategory[d.document_category] = byCategory[d.document_category] || []).push(d);
              });
              const statusColor = {
                not_uploaded: "#8f9a8d",
                pending_review: "#f59e0b",
                approved: "#033021",
                rejected: "#b42318",
                requires_revision: "#d97706",
              };
              const statusLabel = {
                not_uploaded: "Not Uploaded",
                pending_review: "Pending Review",
                approved: "Approved",
                rejected: "Rejected",
                requires_revision: "Requires Revision",
              };
              async function getDocUrl(path) {
                if (!path) return null;
                const { data, error } = await sb.storage
                  .from("property-legal-documents")
                  .createSignedUrl(path, 3600);
                if (error) return null;
                return data.signedUrl;
              }
              const modal = document.createElement("div");
              modal.className = "modal";
              modal.style.display = "block";
              let catSectionsHtml = "";
              for (const cat of DOC_CATEGORIES_ADMIN) {
                const catDocs = byCategory[cat.id] || [];
                if (!catDocs.length) continue;
                let catDocsHtml = "";
                for (const d of catDocs) {
                  const isPDF = d.file_type === "application/pdf" || d.original_file_name.toLowerCase().endsWith(".pdf");
                  const isImage = d.file_type && d.file_type.startsWith("image/");
                  const docUrl = await getDocUrl(d.file_path);
                  const color = statusColor[d.review_status] || "#8f9a8d";
                  const label = statusLabel[d.review_status] || d.review_status;
                  const isPending = d.review_status === "pending_review";
                  const reviewControls = isPending
                    ? `
                                  <div style="display:flex;flex-direction:column;gap:6px;margin-top:8px">
                                    <div style="display:flex;gap:6px">
                                      <button class="button mini" data-doc-action="approve" data-doc-id="${d.id}" style="background:#033021;color:#fff;border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:600">Approve</button>
                                      <button class="button secondary mini" data-doc-action="reject" data-doc-id="${d.id}" style="border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:600">Reject</button>
                                      <button class="button secondary mini" data-doc-action="revision" data-doc-id="${d.id}" style="border:none;border-radius:6px;padding:4px 10px;font-size:11px;font-weight:600">Request Revision</button>
                                    </div>
                                    <div style="margin-top:6px">
                                      <label style="display:block;font-size:11px;font-weight:600;color:#264236;margin-bottom:4px">Admin remarks</label>
                                      <textarea data-doc-remarks="${d.id}" style="width:100%;padding:6px 8px;border:1px solid #e2d7c4;border-radius:6px;font-size:11px;resize:vertical">${llEscape(d.admin_remarks || "")}</textarea>
                                    </div>
                                  </div>
                                `
                    : `
                                  ${d.admin_remarks ? `<div style="font-size:11px;color:#5f6b60;margin-top:4px"><em>Remarks: ${llEscape(d.admin_remarks)}</em></div>` : ""}
                                `;
                  const thumb = isImage ? `<img src="${llEscape(docUrl)}" alt="${llEscape(d.original_file_name)}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;border:1px solid #e2d7c4">` : isPDF ? `<div style="width:40px;height:40px;border-radius:6px;background:#f3ece0;display:flex;align-items:center;justify-content:center;font-size:16px;color:#b42318;border:1px solid #e2d7c4">PDF</div>` : `<div style="width:40px;height:40px;border-radius:6px;background:#f3ece0;display:flex;align-items:center;justify-content:center;font-size:16px;color:#5f6b60;border:1px solid #e2d7c4">DOC</div>`;
                  catDocsHtml += `<div style="display:flex;flex-direction:column;gap:8px;padding:10px;border:1px solid #e9decd;border-radius:8px;background:#fff">
                                <div style="display:flex;align-items:center;justify-content:space-between;width:100%">
                                  <div style="display:flex;align-items:center;gap:10px;flex:1">
                                    ${thumb}
                                    <div>
                                      <div style="font-size:13px;font-weight:600;color:#04251a">${llEscape(d.original_file_name)}</div>
                                      <div style="font-size:11px;color:#5f6b60">${d.visibility}</div>
                                    </div>
                                  </div>
                                  <div style="display:flex;align-items:center;gap:8px">
                                    <span class="tag" style="background:${color}20;color:${color};font-size:10px;font-weight:700;padding:2px 8px;border-radius:4px;border:1px solid ${color}40">${label}</span>
                                    ${docUrl ? `<a href="${llEscape(docUrl)}" target="_blank" rel="noopener noreferrer" style="background:#033021;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;text-decoration:none;font-weight:600">View</a>` : `<button class="button" style="background:#e2d7c4;color:#5f6b60;border:none;border-radius:6px;padding:6px 12px;font-size:12px;cursor:not-available">Unavailable</button>`}
                                  </div>
                                </div>
                                ${reviewControls}
                              </div>`;
                }
                catSectionsHtml += `
                          <div style="margin-bottom:8px">
                            <h4 style="font-size:12px;font-weight:700;color:#033021;margin:0 0 8px 0;text-transform:uppercase">${cat.label}</h4>
                            ${catDocsHtml}
                          </div>
                        `;
              }
              modal.innerHTML = `
                <div class="modal-content" style="max-width:720px">
                  <h3 style="margin:0 0 16px 0">Legal Documents — ${llEscape(x.title)}</h3>
                  <div style="display:flex;flex-direction:column;gap:16px">
                    ${catSectionsHtml}
                  </div>
                  <div style="margin-top:16px;padding-top:16px;border-top:1px solid #e9decd">
                    <button class="button secondary" onclick="this.closest('.modal').remove()" style="width:100%">Close</button>
                  </div>
                </div>
              `;
              document.body.appendChild(modal);
              modal.addEventListener("click", async (e) => {
                if (e.target === modal) { modal.remove(); return; }
                const btn = e.target.closest("[data-doc-action]");
                if (!btn) return;
                const action = btn.dataset.docAction;
                const docId = btn.dataset.docId;
                const remarksEl = modal.querySelector(`[data-doc-remarks="${docId}"]`);
                const remarks = remarksEl ? remarksEl.value : "";
                let newStatus;
                if (action === "approve") newStatus = "approved";
                else if (action === "reject") newStatus = "rejected";
                else if (action === "revision") newStatus = "requires_revision";
                if (!newStatus) return;
                try {
                  const { error } = await sb
                    .from("property_documents")
                    .update({ review_status: newStatus, admin_remarks: remarks || null })
                    .eq("id", docId);
                  if (error) throw error;
                  modal.remove();
                  await renderDocsModal();
                } catch (err) {
                  say(err.message);
                }
              });
              modal.addEventListener("click", (e) => {
                if (e.target === modal) modal.remove();
              });
            }
            renderDocsModal();
            return;
          }
          say("Listing updated.");
          listingsPage = 1;
          await load();
        } catch (err) {
          say(err.message);
        }
      });
      $("#inquiries-body").addEventListener("click", async (e) => {
        const b = e.target.closest("[data-inquiry-action]");
        if (!b) return;
        const inquiry = inquiries.find((x) => x.id === b.dataset.id);
        if (!inquiry) return;
        const action = b.dataset.inquiryAction;

        try {
          if (action === "status") {
            const next = b.dataset.nextStatus;
            if (next) {
              await update("inquiries", inquiry.id, { status: next });
            }
          } else if (action === "reply") {
            openChatPopup(inquiry.id);
          } else if (action === "delete") {
            if (!confirm("Delete this inquiry?")) return;
            const { error } = await sb
              .from("inquiries")
              .delete()
              .eq("id", inquiry.id);
            if (error) throw error;
          }
          say("Inquiry updated.");
          await load();
        } catch (err) {
          say(err.message);
        }
      });
    } catch (e) {
      say(e.message);
    }
  });
})();
