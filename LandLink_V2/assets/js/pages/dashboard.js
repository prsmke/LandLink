(() => {
  const $ = (s) => document.querySelector(s);
  let me = null,
    editing = null;
  let pendingDocs = [];
  let existingDocs = [];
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
  const DOC_CATEGORIES = [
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

  function docIds(catId) {
    return {
      box: `dl-doc-box-${catId}`,
      file: `dl-doc-file-${catId}`,
      placeholder: `dl-doc-placeholder-${catId}`,
      preview: `dl-doc-preview-${catId}`,
      img: `dl-doc-img-${catId}`,
      name: `dl-doc-name-${catId}`,
      size: `dl-doc-size-${catId}`,
      remove: `dl-doc-remove-${catId}`,
      status: `dl-doc-status-${catId}`,
      progress: `dl-doc-progress-${catId}`,
      progressBar: `dl-doc-progress-bar-${catId}`,
    };
  }

  const extraFields = {
    sale: `<h3>Sale Details</h3><label>Legal status<select name="legal_status"><option value="">Select</option><option>Clean</option><option>Slight issue</option></select></label><label>Title type<select name="title_type"><option value="">Select</option><option>Clean title</option><option>Tax declaration</option><option>In process</option></select></label><label>Payment reference<select name="payment_reference"><option value="">Select</option><option>Full cash</option><option>Bank financing</option><option>Owner financing</option><option>Installment plan</option></select></label>`,
    lease: `<h3>Lease Details</h3><label>Minimum lease duration<input name="lease_min_duration" type="number" min="1" placeholder="e.g. 12 months" required></label><label>Maximum lease duration<input name="lease_max_duration" type="number" min="1" placeholder="e.g. 60 months" required></label><label>Lease rate (PHP)<input name="lease_rate" type="number" min="0" required></label><label>Rate period<select name="lease_rate_period"><option>month</option><option>year</option><option>sqm-month</option><option>sqm-year</option></select></label><label>Payment terms<input name="lease_payment" placeholder="e.g. Monthly, quarterly, annual" required></label><label>Permitted land use<input name="permitted_land_use" placeholder="e.g. Agriculture, warehouse, commercial" required></label><label>Can tenant build?<select name="tenant_can_build"><option value="">Select</option><option>Yes</option><option>No</option><option>Negotiable</option></select></label><label>Construction type<select name="construction_type"><option value="">Select</option><option>Temporary structures only</option><option>Permanent construction allowed</option><option>No construction allowed</option><option>Subject to owner approval</option></select></label><label>Security deposit (PHP)<input name="security_deposit" type="number" min="0" required></label><label>Advance lease (PHP)<input name="advance_lease" type="number" min="0" required></label>`,
    rent: `<h3>Rental Details</h3><label>Monthly rental rate (PHP)<input name="rental_rate_month" type="number"></label><label>Rental period<input name="rental_period" placeholder="e.g. Monthly, 1 year minimum" required></label><label>Allowed uses<input name="allowed_uses" placeholder="e.g. Parking, storage, commercial" required></label>`,
  };
  function fields() {
    const k = $("#kind").value;
    const extrasEl = $("#extras");
    if (!extrasEl) return;
    extrasEl.innerHTML = extraFields[k] || "";
    const h3 = extrasEl.querySelector("h3");
    if (h3) h3.className = "wide";
  }
  function values() {
    const f = new FormData($("#property-form")),
      details = {};
    for (const [k, v] of f.entries())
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
        ].includes(k)
      )
        details[k] = v;
    return {
      title: f.get("title"),
      location: f.get("location"),
      map_url: f.get("map_url") || null,
      price: Number(f.get("price")),
      area_sqm: Number(f.get("area_sqm")),
      listing_kind: f.get("listing_kind"),
      land_type: f.get("land_type"),
      description: f.get("description"),
      details,
    };
  }
  async function loadInquiries() {
    const container = document.getElementById("inquiry-results");
    if (!container) return;
    try {
      // inquiries has no owner_id column; join through listings to find
      // inquiries for this owner's approved or pending listings.
      const { data, error } = await sb
        .from("inquiries")
        .select("*, listings(title, location, owner_id)")
        .eq("listings.owner_id", me.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      const items = data || [];
      if (items.length === 0) {
        container.innerHTML = '<p style="color:#5f6b60;">No inquiries yet. When someone is interested in your property, they will appear here.</p>';
        return;
      }
      container.innerHTML = items
        .map(
          (x) => `
            <article class="member-item">
              <h3>${llEscape(x.subject)}</h3>
              <p><strong>From:</strong> ${llEscape(x.name)} &lt;${llEscape(x.email)}&gt;${x.phone ? ` · ${llEscape(x.phone)}` : ""}</p>
              ${x.listings ? `<p><small>Property: ${llEscape(x.listings.title)} (${llEscape(x.listings.location)})</small></p>` : ""}
              <p>${llEscape(x.message)}</p>
              <p><span class="status-pill" style="${x.status === "new" ? "background:#f1e9dc;color:#033021" : ""}">${llEscape(x.status === "new" ? "New" : x.status === "replied" ? "Replied" : x.status)}</span></p>
              <div class="actions">
                <button class="button secondary" data-reply="${x.id}">Reply</button>
                <button class="button secondary" data-delete-inquiry="${x.id}">Delete</button>
              </div>
            </article>
          `,
        )
        .join("");
    } catch (err) {
      container.innerHTML = `<p style="color:#b00;">${llEscape(err.message)}</p>`;
    }
  }

  async function load() {
    const { data, error } = await sb
      .from("listings")
      .select("*")
      .eq("owner_id", me.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    window.$t("#count-all", data.length);
    window.$t(
      "#count-approved",
      data.filter((x) => x.status === "approved").length,
    );
    window.$t(
      "#count-pending",
      data.filter((x) => x.status === "pending").length,
    );
    $("#listing-results").innerHTML =
      data
        .map(
          (x) =>
            `<article class="member-item">${x.image_url ? `<img src="${llEscape(x.image_url)}">` : ""}<h3>${llEscape(x.title)}</h3><p>${llEscape(x.location)}</p><strong>${llMoney(x.price)}</strong><p><small>${llEscape(x.listing_kind)} · ${llEscape(x.land_type)} · ${Number(x.area_sqm || 0).toLocaleString()} sqm</small></p><p><span class="status-pill">${llEscape(x.status)}</span></p><div class="actions"><button class="button secondary" data-edit="${x.id}">Edit</button><button class="button secondary" data-delete="${x.id}">Delete</button></div></article>`,
        )
        .join("") || "<p>No listings yet. Add your first property above.</p>";
    window.myRows = data;
    await loadInquiries();
  }
  async function upload(file) {
    if (!file) return null;
    if (file.size > 8 * 1024 * 1024)
      throw Error("Image must be 8 MB or smaller.");
    const ext = (file.name.split(".").pop() || "jpg").toLowerCase(),
      path = `${me.id}/${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage
      .from("property-images")
      .upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return sb.storage.from("property-images").getPublicUrl(path).data.publicUrl;
  }
  async function uploadDoc(file, visibility) {
    if (!file) return null;
    if (file.size > 10 * 1024 * 1024)
      throw Error("Document must be 10 MB or smaller.");
    const ext = (file.name.split(".").pop() || "pdf").toLowerCase(),
      path = `${me.id}/${visibility}_${crypto.randomUUID()}.${ext}`;
    const { error } = await sb.storage
      .from("property-legal-documents")
      .upload(path, file, { upsert: false, contentType: file.type });
    if (error) throw error;
    return { path };
  }
  async function getDocUrl(path) {
    if (!path) return null;
    const { data, error } = await sb.storage
      .from("property-legal-documents")
      .createSignedUrl(path, 3600);
    if (error) return null;
    return data.signedUrl;
  }

  function initDocUpload() {
    DOC_CATEGORIES.forEach(({ id: catId }) => {
      const fileInput = $(`#${docIds(catId).file}`);
      if (!fileInput) return;

      fileInput.addEventListener("change", function () {
        const file = fileInput.files && fileInput.files[0];
        const ids = docIds(catId);
        const placeholder = $(`#${ids.placeholder}`);
        const preview = $(`#${ids.preview}`);
        const previewImg = $(`#${ids.img}`);
        const nameEl = $(`#${ids.name}`);
        const sizeEl = $(`#${ids.size}`);
        const statusEl = $(`#${ids.status}`);
        const progressEl = $(`#${ids.progress}`);
        const progressBar = $(`#${ids.progressBar}`);
        const removeBtn = $(`#${ids.remove}`);

        if (!file) {
          if (placeholder) placeholder.style.display = "block";
          if (preview) preview.style.display = "none";
          if (statusEl) statusEl.textContent = "Not Uploaded";
          if (statusEl) statusEl.style.color = "#5f6b60";
          // Remove from pendingDocs
          pendingDocs = pendingDocs.filter((d) => d.category !== catId);
          renderDocList();
          return;
        }

        const allowed = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
        if (!allowed.includes(file.type)) {
          window.$t("#form-status", "Unsupported file type for " + catId + ". Use PDF, JPG, PNG, or WEBP.");
          fileInput.value = "";
          return;
        }
        if (file.size > 10 * 1024 * 1024) {
          window.$t("#form-status", "File too large for " + catId + ". Maximum size is 10 MB.");
          fileInput.value = "";
          return;
        }

        // Remove any existing pending doc for this category, then add new
        pendingDocs = pendingDocs.filter((d) => d.category !== catId);
        pendingDocs.push({ file, category: catId, visibility: "public" });

        const url = URL.createObjectURL(file);
        if (placeholder) placeholder.style.display = "none";
        if (preview) preview.style.display = "flex";
        if (previewImg) { previewImg.src = url; previewImg.style.display = "block"; }
        if (nameEl) nameEl.textContent = file.name;
        if (sizeEl) sizeEl.textContent = (file.size / 1024 / 1024).toFixed(2) + " MB";
        if (statusEl) statusEl.textContent = "Ready to upload";
        if (statusEl) statusEl.style.color = "#033021";
        window.$t("#form-status", "");

        removeBtn.onclick = () => {
          fileInput.value = "";
          if (placeholder) placeholder.style.display = "block";
          if (preview) preview.style.display = "none";
          if (statusEl) statusEl.textContent = "Not Uploaded";
          if (statusEl) statusEl.style.color = "#5f6b60";
          pendingDocs = pendingDocs.filter((d) => d.category !== catId);
          renderDocList();
        };

        renderDocList();
      });
    });
  }

  function renderDocList() {
    const container = $("#dl-documents-list");
    if (!container) return;
    container.innerHTML = "";

    const allDocs = [...pendingDocs, ...existingDocs];

    if (allDocs.length === 0) {
      container.innerHTML = '<p style="font-size:12px;color:#5f6b60;margin:0">No documents uploaded yet.</p>';
      return;
    }

    allDocs.forEach((doc, idx) => {
      const isPending = idx < pendingDocs.length;
      const item = document.createElement("div");
      item.style.cssText = "display:flex;align-items:center;justify-content:space-between;padding:10px;border:1px solid #e9decd;border-radius:8px;margin-bottom:8px;background:#fff";
      const isImage = doc.file_type && doc.file_type.startsWith("image/");
      const isPDF = doc.file_type === "application/pdf" || (doc.original_file_name || "").toLowerCase().endsWith(".pdf");
      const previewHtml = isImage
        ? `<img src="${doc.previewUrl || doc.file_path}" style="width:40px;height:40px;border-radius:6px;object-fit:cover;border:1px solid #e2d7c4">`
        : isPDF
        ? `<div style="width:40px;height:40px;border-radius:6px;background:#f3ece0;display:flex;align-items:center;justify-content:center;font-size:16px;color:#b42318;border:1px solid #e2d7c4">PDF</div>`
        : `<div style="width:40px;height:40px;border-radius:6px;background:#f3ece0;display:flex;align-items:center;justify-content:center;font-size:16px;color:#5f6b60;border:1px solid #e2d7c4">DOC</div>`;
      item.innerHTML = `
        <div style="display:flex;align-items:center;gap:10px;flex:1">
          ${previewHtml}
          <div>
            <div style="font-size:13px;font-weight:600;color:#04251a">${doc.original_file_name}</div>
            <div style="font-size:11px;color:#5f6b60">${doc.document_category || doc.category} · ${doc.visibility}</div>
          </div>
        </div>
        <button type="button" style="background:#b42318;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-size:12px;cursor:pointer" data-remove-doc="${isPending ? 'pending-' : 'existing-'}${doc.id || idx}" title="Remove">
          Remove
        </button>
      `;
      container.appendChild(item);
    });

    container.querySelectorAll("[data-remove-doc]").forEach(btn => {
      btn.addEventListener("click", function () {
        const key = btn.dataset.removeDoc;
        if (key.startsWith("pending-")) {
          const pIdx = Number(key.replace("pending-", ""));
          const doc = pendingDocs[pIdx];
          if (doc && doc.category) {
            const fileInput = $(`#dl-doc-file-${doc.category}`);
            if (fileInput) fileInput.value = "";
            const ids = docIds(doc.category);
            const placeholder = $(`#${ids.placeholder}`);
            const preview = $(`#${ids.preview}`);
            const statusEl = $(`#${ids.status}`);
            if (placeholder) placeholder.style.display = "block";
            if (preview) preview.style.display = "none";
            if (statusEl) { statusEl.textContent = "Not Uploaded"; statusEl.style.color = "#5f6b60"; }
          }
          pendingDocs.splice(pIdx, 1);
        } else {
          const eIdx = Number(key.replace("existing-", ""));
          existingDocs.splice(eIdx, 1);
          // Mark for deletion on save
          if (!window.docsToDelete) window.docsToDelete = [];
          window.docsToDelete.push(allDocs[eIdx].id);
        }
        renderDocList();
      });
    });
  }

  async function save(e) {
    e.preventDefault();
    if ($("#kind").value === "lease") {
      const min = Number($("[name=lease_min_duration]").value),
        max = Number($("[name=lease_max_duration]").value);
      if (max < min) {
        window.$t("#form-status", "Maximum lease duration must be equal to or greater than minimum duration.");
        return;
      }
    }
    const status = $("#form-status"),
      btn = $("#property-form .actions button:not([type=button])");
    if (!status) return;

    btn.disabled = true;
    status.textContent = "Saving…";
    try {
      const v = values(),
        id = $("[name=id]").value,
        file = $("[name=photo]").files[0];
      if (file) v.image_url = await upload(file);
      let listingId = id;
      if (id) {
        const old = window.myRows.find((x) => x.id === id);
        if (!v.image_url) v.image_url = old.image_url;
        v.status = "pending";
        const { error } = await sb.from("listings").update(v).eq("id", id);
        if (error) throw error;
        listingId = id;
      } else {
        v.owner_id = me.id;
        v.status = "pending";
        const { data, error } = await sb.from("listings").insert(v).select();
        if (error) throw error;
        listingId = data[0].id;
      }

      // Upload pending documents
      for (const doc of pendingDocs) {
        const uploaded = await uploadDoc(doc.file, doc.visibility);
        if (!uploaded) continue;
        const { error: docError } = await sb
          .from("property_documents")
          .insert({
            listing_id: listingId,
            owner_id: me.id,
            document_category: doc.category,
            original_file_name: doc.file.name,
            file_path: uploaded.path,
            file_type: doc.file.type,
            file_size: doc.file.size,
            visibility: doc.visibility,
          });
        if (docError) throw docError;
      }

      // Delete documents marked for removal
      if (window.docsToDelete) {
        for (const docId of window.docsToDelete) {
          // Get file path before deleting
          const { data: docData } = await sb
            .from("property_documents")
            .select("file_path")
            .eq("id", docId)
            .single();
          if (docData?.file_path) {
            await sb.storage.from("property-legal-documents").remove([docData.file_path]);
          }
          await sb.from("property_documents").delete().eq("id", docId);
        }
        window.docsToDelete = [];
      }
    } catch (err) {
      status.textContent = err.message;
      btn.disabled = false;
      return;
    }
    status.textContent = "Listing saved and submitted for review.";
    $("#property-form").reset();
    $("[name=id]").value = "";
    window.$t("#form-heading", "List a Property");
    fields();
    pendingDocs = [];
    existingDocs = [];
    window.docsToDelete = [];
    renderDocList();
    DOC_CATEGORIES.forEach(({ id: catId }) => {
      const fileInput = $(`#dl-doc-file-${catId}`);
      if (fileInput) fileInput.value = "";
      const ids = docIds(catId);
      const placeholder = $(`#${ids.placeholder}`);
      const preview = $(`#${ids.preview}`);
      const previewImg = $(`#${ids.img}`);
      const nameEl = $(`#${ids.name}`);
      const sizeEl = $(`#${ids.size}`);
      const statusEl = $(`#${ids.status}`);
      if (placeholder) placeholder.style.display = "block";
      if (preview) preview.style.display = "none";
      if (previewImg) { previewImg.style.display = "none"; previewImg.src = ""; }
      if (nameEl) nameEl.textContent = "";
      if (sizeEl) sizeEl.textContent = "";
      if (statusEl) { statusEl.textContent = "Not Uploaded"; statusEl.style.color = "#5f6b60"; }
    });
    await load().catch((e) => console.error("Failed to reload listings:", e));
    const myListings = $("#my-listings");
    if (myListings)
      myListings.scrollIntoView({ behavior: "smooth", block: "nearest" });
    btn.disabled = false;
  }
  document.addEventListener("DOMContentLoaded", async () => {
    if (!llReady) {
      alert("Configure Supabase in assets/js/core/config.js first.");
      return;
    }
    try {
      const session = await llGuard({ approved: false });
      if (!session) return;
      me = session.user;
window.$t("#welcome", "Welcome, " + (session.profile.full_name || me.email));
      $("#kind").addEventListener("change", fields);
      fields();
      $("#property-form").addEventListener("submit", save);
      initDocUpload();
      renderDocList();
      $("#reset-form").onclick = () => {
        editing = null;
        $("#property-form").reset();
        $("[name=id]").value = "";
        window.$t("#form-heading", "List a Property");
        fields();
        pendingDocs = [];
        existingDocs = [];
        window.docsToDelete = [];
        renderDocList();
        DOC_CATEGORIES.forEach(({ id: catId }) => {
          const fileInput = $(`#dl-doc-file-${catId}`);
          if (fileInput) fileInput.value = "";
          const ids = docIds(catId);
          const placeholder = $(`#${ids.placeholder}`);
          const preview = $(`#${ids.preview}`);
          const previewImg = $(`#${ids.img}`);
          const nameEl = $(`#${ids.name}`);
          const sizeEl = $(`#${ids.size}`);
          const statusEl = $(`#${ids.status}`);
          if (placeholder) placeholder.style.display = "block";
          if (preview) preview.style.display = "none";
          if (previewImg) { previewImg.style.display = "none"; previewImg.src = ""; }
          if (nameEl) nameEl.textContent = "";
          if (sizeEl) sizeEl.textContent = "";
          if (statusEl) { statusEl.textContent = "Not Uploaded"; statusEl.style.color = "#5f6b60"; }
        });
      };
      $("#listing-results").addEventListener("click", async (e) => {
        const edit = e.target.closest("[data-edit]"),
          del = e.target.closest("[data-delete]");
        if (edit) {
          const x = window.myRows.find((r) => r.id === edit.dataset.edit);
          editing = x;
          const f = $("#property-form");
          $("#kind").value = x.listing_kind;
          fields();
          for (const [k, v] of Object.entries(x))
            if (f.elements[k] && typeof v !== "object")
              f.elements[k].value = v ?? "";
          for (const [k, v] of Object.entries(x.details || {}))
            if (f.elements[k]) {
              const el = f.elements[k];
              el.value = el.type === "number" ? parseFloat(v) || "" : (v ?? "");
            }
          $("[name=id]").value = x.id;
          window.$t("#form-heading", "Edit Property");
          // Load existing documents for this listing
          try {
            const { data: docs, error: docsErr } = await sb
              .from("property_documents")
              .select("*")
              .eq("listing_id", x.id);
            if (!docsErr && docs) {
              existingDocs = [];
              for (const d of docs) {
                existingDocs.push({
                  id: d.id,
                  document_category: d.document_category,
                  original_file_name: d.original_file_name,
                  file_path: d.file_path,
                  file_type: d.file_type,
                  file_size: d.file_size,
                  visibility: d.visibility,
                  previewUrl: d.visibility === 'public' ? await getDocUrl(d.file_path) : null,
                });
              }
              renderDocList();
            }
          } catch (e) {
            console.error("Failed to load existing documents:", e);
          }
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
        if (del && confirm("Delete this property listing?")) {
          const listingId = del.dataset.delete;
          // Get documents to delete storage files
          const { data: docs } = await sb
            .from("property_documents")
            .select("file_path")
            .eq("listing_id", listingId);
          if (docs?.length) {
            const paths = docs.map((d) => d.file_path).filter(Boolean);
            if (paths.length) {
              await sb.storage.from("property-legal-documents").remove(paths);
            }
          }
          const { error } = await sb.from("listings").delete().eq("id", listingId);
          if (error) alert(error.message);
          else load();
        }
      });
      $("#inquiry-results").addEventListener("click", async (e) => {
        const reply = e.target.closest("[data-reply]"),
          delInq = e.target.closest("[data-delete-inquiry]");
        if (reply) {
          openChatPopup(reply.dataset.reply);
          return;
        }
        if (delInq && confirm("Delete this inquiry?")) {
          try {
            const { error } = await sb
              .from("inquiries")
              .delete()
              .eq("id", delInq.dataset.deleteInquiry);
            if (error) throw error;
            await loadInquiries();
          } catch (err) {
            alert(err.message);
          }
        }
      });
      await load();
    } catch (e) {
      alert(e.message);
    }
  });
})();
