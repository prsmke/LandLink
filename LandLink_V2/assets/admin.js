(() => {
  const $ = (s) => document.querySelector(s);
  let profiles = [],
    listings = [],
    inquiries = [],
    adminId = null;
  let listingsPage = 1;
  const ADMIN_LISTINGS_PER_PAGE = 10;
  const say = (t) => window.$t("#admin-status", t);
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
    const [u, l, q] = await Promise.all([
      sb.from("profiles").select("*").order("created_at", { ascending: false }),
      sb
        .from("listings")
        .select("*,profiles(full_name,email)")
        .order("created_at", { ascending: false }),
      sb
        .from("inquiries")
        .select("*, listings(title, location, owner_id)")
        .order("created_at", { ascending: false }),
    ]);
    for (const r of [u, l, q]) if (r.error) throw r.error;
    profiles = u.data;
    listings = l.data;
    inquiries = q.data;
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
          `<tr><td><strong>${llEscape(p.full_name || "—")}</strong><br><small>${llEscape(p.id)}</small></td><td>${p.avatar_url ? `<img src="${llEscape(p.avatar_url)}" style="width:36px;height:36px;border-radius:50%;object-fit:cover;border:1px solid #d6dfd9">` : `<div style="width:36px;height:36px;border-radius:50%;background:#f3f4f6;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:700;color:#6b7280">${(p.full_name||"?").split(" ").map(n=>n[0]).join("").toUpperCase().slice(0,2)}</div>`}</td><td>${llEscape(p.email || "")}<br>${llEscape(p.phone || "")}</td><td>${llEscape(p.country || "—")}<br>${llEscape(p.city_state || "—")} ${llEscape(p.postal_code || "")}</td><td>${llEscape(p.tax_id || "—")}</td><td>${llEscape(p.account_type || "buyer")}<br><span class="tag">${llEscape(p.role)}</span></td><td>${llEscape(p.account_status)}</td><td>${p.role === "admin" ? "Admin account" : `<button class="button mini" data-user-action="approve" data-id="${p.id}">Approve</button><button class="button secondary mini" data-user-action="reject" data-id="${p.id}">Reject</button><button class="button secondary mini" data-user-action="edit" data-id="${p.id}">Edit</button><button class="button secondary mini" data-user-action="delete" data-id="${p.id}">Delete</button>`}</td></tr>`,
      )
      .join("");
    const totalListingsPages = Math.ceil(listings.length / ADMIN_LISTINGS_PER_PAGE);
    const start = (listingsPage - 1) * ADMIN_LISTINGS_PER_PAGE;
    const pageListings = listings.slice(start, start + ADMIN_LISTINGS_PER_PAGE);
    $("#listings-body").innerHTML = pageListings
      .map(
        (x) =>
          `<tr><td><strong>${llEscape(x.title)}</strong><br>${llEscape(x.location)}<br><small>${llEscape(x.listing_kind)} · ${llEscape(x.land_type)}</small></td><td>${llEscape(x.profiles?.full_name || x.owner_id)}</td><td>${llMoney(x.price)}</td><td>${llEscape(x.status)}</td><td><button class="button mini" data-list-action="approve" data-id="${x.id}">Approve</button><button class="button secondary mini" data-list-action="reject" data-id="${x.id}">Reject</button><button class="button secondary mini" data-list-action="edit" data-id="${x.id}">Edit</button><button class="button secondary mini" data-list-action="delete" data-id="${x.id}">Delete</button></td></tr>`,
      )
      .join("");
    renderAdminListingsPagination(totalListingsPages);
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
          <td><span class="${statusClass}">${llEscape(statusLabel)}</span></td>
          <td>
            ${nextStatus ? `<button class="button mini" data-inquiry-action="status" data-id="${x.id}" data-next-status="${nextStatus}">${nextLabel}</button>` : ""}
            <button class="button secondary mini" data-inquiry-action="reply" data-id="${x.id}">Reply</button>
            <button class="button secondary mini" data-inquiry-action="delete" data-id="${x.id}">Delete</button>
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
  document.addEventListener("DOMContentLoaded", async () => {
    if (!llReady) {
      alert("Configure Supabase in assets/config.js first.");
      return;
    }
    try {
      const s = await llGuard({ admin: true, approved: false });
      if (!s) return;
      adminId = s.user.id;
      await load();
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
            image_url,
            status: "approved",
            details: {},
          };
          for (const [k, val] of f.entries())
            if (
              ![
                "owner_id",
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
            status: f.get("status"),
            details: {},
          };
          if (image_url) v.image_url = image_url;
          for (const [k, val] of f.entries())
            if (
              ![
                "id",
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
                "Permanently delete this user account and their profile? This cannot be undone.",
              )
            )
              return;
            const { error } = await sb.rpc("admin_delete_user", {
              p_user_id: p.id,
            });
            if (error) throw error;
          }
          say(a === "delete" ? "User account deleted." : "User updated.");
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
            const { error } = await sb.from("listings").delete().eq("id", x.id);
            if (error) throw error;
          }
          if (a === "edit") {
            openEditListingModal(x);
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
