      (async function () {
        var $ = function (s, r) {
          return (r || document).querySelector(s);
        };
        var $$ = function (s, r) {
          return Array.prototype.slice.call(
            (r || document).querySelectorAll(s),
          );
        };

        // Reveal page content immediately so the auth notice is visible
        document.body.classList.remove("auth-loading");

        // Block rejected/pending users from accessing the member dashboard
        const auth = await llGuard({ approved: true });
        if (!auth) return;

        var app = $("#dl-app");
        var views = $$("[data-view]");
        var TITLES = {
          dashboard: "Member Dashboard",
          profile: "Profile",
          inquiries: "Listing Inquiries",
          listings: "My Listings",
          "add-listing": "Add Listing",
        };
        var LEGACY = { "my-listings": "listings", "my-inquiries": "inquiries" };
        var editing = null;
        var profileData = {};

        /* ---------- Hash routing ---------- */
        function currentView() {
          var h = (location.hash || "").replace("#", "");
          h = LEGACY[h] || h;
          return TITLES[h] ? h : "dashboard";
        }
        function route() {
          var v = currentView();
          views.forEach(function (el) {
            el.hidden = el.getAttribute("data-view") !== v;
          });
          $$(".dl-nav a").forEach(function (a) {
            if (a.getAttribute("data-nav") === v)
              a.setAttribute("aria-current", "page");
            else a.removeAttribute("aria-current");
          });
          document.title = TITLES[v] + " | LandLink";
          closeDrawer();
          window.scrollTo(0, 0);
        }
        window.addEventListener("hashchange", route);

        /* ---------- Drawer ---------- */
        function openDrawer() {
          app.classList.add("nav-open");
          $("#dl-burger").setAttribute("aria-expanded", "true");
        }
        function closeDrawer() {
          app.classList.remove("nav-open");
          $("#dl-burger").setAttribute("aria-expanded", "false");
        }
        $("#dl-burger").addEventListener("click", function () {
          app.classList.contains("nav-open") ? closeDrawer() : openDrawer();
        });
        $("#dl-scrim").addEventListener("click", closeDrawer);
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape") closeDrawer();
        });

        /* ---------- Toasts (mirrors #form-status) ---------- */
        function toast(msg, isError) {
          if (!msg) return;
          var t = document.createElement("div");
          t.className = "dl-toast" + (isError ? " error" : "");
          t.textContent = msg;
          $("#dl-toasts").appendChild(t);
          setTimeout(function () {
            t.remove();
          }, 4500);
        }
        var statusEl = $("#form-status");
        var lastStatus = "";
        if (statusEl) {
          new MutationObserver(function () {
            var txt = statusEl.textContent.trim();
            if (txt && txt !== lastStatus && !/…$/.test(txt)) {
              toast(
                txt,
                /error|fail|could not|unable|invalid|denied/i.test(txt),
              );
            }
            lastStatus = txt;
          }).observe(statusEl, {
            childList: true,
            characterData: true,
            subtree: true,
          });
        }

        /* ---------- Decorate rendered cards, counts, previews, empty states ---------- */
        var listEl = $("#listing-results");
        var inqEl = $("#inquiry-results");
        var seenListings = false,
          seenInquiries = false;

        function txt(el) {
          return (el.textContent || "").trim().toLowerCase();
        }

        function itemStatus(item) {
          var pill = $(".status-pill, .badge", item);
          if (pill) return txt(pill);
          var m = txt(item).match(
            /\b(approved|pending|rejected|replied|new)\b/,
          );
          return m ? m[1] : "";
        }

        function decorate(container) {
          $$(".member-item", container).forEach(function (item) {
            var pill = $(".status-pill, .badge", item);
            if (pill) pill.setAttribute("data-status", txt(pill));
          });
          $$("button", container).forEach(function (b) {
            var t = txt(b);
            if (t === "delete") b.classList.add("dl-danger");
            else if (t === "edit" || t === "reply")
              b.classList.add("dl-primary");
          });
        }

        function cleanPlaceholder(container) {
          // Hide "Loading…" / "No …" text that member.js renders; the styled states replace it.
          Array.prototype.forEach.call(container.children, function (c) {
            if (c.classList && c.classList.contains("member-item")) return;
            if (
              /^(loading|no |you have no|you haven)/i.test(
                (c.textContent || "").trim(),
              )
            )
              c.hidden = true;
          });
        }

        function fillPreview(source, target, n) {
          target.innerHTML = "";
          var items = $$(".member-item", source).slice(0, n);
          if (!items.length) {
            var e = document.createElement("div");
            e.className = "dl-empty";
            e.textContent = "Nothing to show yet.";
            target.appendChild(e);
            return;
          }
          items.forEach(function (it) {
            var c = it.cloneNode(true);
            $$("[id]", c).forEach(function (x) {
              x.removeAttribute("id");
            });
            $$(".actions", c).forEach(function (x) {
              x.remove();
            });
            target.appendChild(c);
          });
        }

        var raf = 0;
        function refresh() {
          cancelAnimationFrame(raf);
          raf = requestAnimationFrame(doRefresh);
        }
        function doRefresh() {
          if (listEl) {
            cleanPlaceholder(listEl);
            decorate(listEl);
            var ls = $$(".member-item", listEl);
            var lc = { rejected: 0 };
            ls.forEach(function (it) {
              if (itemStatus(it) === "rejected") lc.rejected++;
            });
            $("#dl-count-rejected").textContent = lc.rejected;
            if (listEl.childNodes.length) seenListings = true;
            if (seenListings) $("#dl-skel-listings").hidden = true;
            $("#dl-empty-listings").hidden = !(seenListings && !ls.length);
            fillPreview(listEl, $("#dl-preview-listings"), 3);
          }
          if (inqEl) {
            cleanPlaceholder(inqEl);
            decorate(inqEl);
            var is = $$(".member-item", inqEl);
            var fresh = 0;
            is.forEach(function (it) {
              if (itemStatus(it) === "new") fresh++;
            });
            $("#dl-count-new").textContent = fresh;
            var badge = $("#nav-new-count");
            badge.textContent = fresh;
            badge.hidden = fresh === 0;
            if (
              is.length ||
              /^(no |you have no)/i.test((inqEl.textContent || "").trim())
            )
              seenInquiries = true;
            if (seenInquiries) $("#dl-skel-inquiries").hidden = true;
            $("#dl-empty-inquiries").hidden = !(seenInquiries && !is.length);
            fillPreview(inqEl, $("#dl-preview-inquiries"), 3);
          }
        }
        var obsOpts = { childList: true, subtree: true, characterData: true };
        if (listEl) new MutationObserver(refresh).observe(listEl, obsOpts);
        if (inqEl) new MutationObserver(refresh).observe(inqEl, obsOpts);
        // Fallback so skeletons never spin forever if a list stays empty.
        setTimeout(function () {
          seenListings = true;
          seenInquiries = true;
          doRefresh();
        }, 5000);

        /* ---------- Edit button -> open Add Listing view (existing edit logic prefills the form) ---------- */
        if (listEl) {
          listEl.addEventListener("click", function (e) {
            var b = e.target.closest("button");
            if (b && txt(b) === "edit") {
              setTimeout(function () {
                location.hash = "#add-listing";
              }, 0);
            }
          });
        }

        /* ---------- Image dropzone preview ---------- */
        var drop = $("#dl-dropzone");
        var fileInput = drop ? $('input[type="file"]', drop) : null;
        var prev = $("#dl-photo-preview");
        function showPreview() {
          if (!fileInput || !prev) return;
          var f = fileInput.files && fileInput.files[0];
          if (f) {
            prev.src = URL.createObjectURL(f);
            prev.classList.add("show");
          } else {
            prev.removeAttribute("src");
            prev.classList.remove("show");
          }
        }
        if (fileInput) {
          fileInput.addEventListener("change", showPreview);
          ["dragenter", "dragover"].forEach(function (ev) {
            drop.addEventListener(ev, function () {
              drop.classList.add("is-drag");
            });
          });
          ["dragleave", "drop"].forEach(function (ev) {
            drop.addEventListener(ev, function () {
              drop.classList.remove("is-drag");
            });
          });
        }
        var resetBtn = $("#reset-form");
        if (resetBtn)
          resetBtn.addEventListener("click", function () {
            setTimeout(showPreview, 0);
          });
        var form = $("#property-form");
        if (form)
          form.addEventListener("reset", function () {
            setTimeout(showPreview, 0);
          });

        /* ---------- Sidebar user block + Profile (read-only, uses the existing Supabase client) ---------- */
        var ACCOUNT = {
          buyer: "Buyer / Tenant",
          seller: "Landowner / Seller",
          both: "Buyer and Landowner",
        };
        function esc(s) {
          return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
            return {
              "&": "&amp;",
              "<": "&lt;",
              ">": "&gt;",
              '"': "&quot;",
              "'": "&#39;",
            }[c];
          });
        }
        function initials(name) {
          var p = String(name || "")
            .trim()
            .split(/\s+/)
            .filter(Boolean);
          if (!p.length) return "?";
          return (
            p[0][0] + (p.length > 1 ? p[p.length - 1][0] : "")
          ).toUpperCase();
        }
        function paintUser(name, email, avatarUrl) {
          var sidebarUser = $("#dl-user");
          if (!sidebarUser) return;
          var displayName = name || "Member";
          var initialsText = String(displayName)
            .trim()
            .split(/\s+/)
            .filter(Boolean);
          initialsText = (
            initialsText.length
              ? initialsText[0][0] +
                (initialsText.length > 1
                  ? initialsText[initialsText.length - 1][0]
                  : "")
              : "?"
          ).toUpperCase();

          if (avatarUrl) {
            sidebarUser.innerHTML =
              '<img class="dl-avatar" src="' +
              esc(avatarUrl) +
              '" alt="Avatar" style="width:49px;height:49px;border-radius:14px;object-fit:cover;flex:none" />' +
              '<div class="dl-user-text"><span class="dl-user-name">' +
              esc(displayName) +
              '</span><span class="dl-user-email">' +
              esc(email || "") +
              "</span></div>";
          } else {
            sidebarUser.innerHTML =
              '<div class="dl-avatar" style="width:49px;height:49px;border-radius:14px;background:var(--green-soft);color:var(--green);font-weight:700;font-size:17px;display:grid;place-items:center;flex:none">' +
              initialsText +
              "</div>" +
              '<div class="dl-user-text"><span class="dl-user-name">' +
              esc(displayName) +
              '</span><span class="dl-user-email">' +
              esc(email || "") +
              "</span></div>";
          }
        }
        function paintProfile(p, email) {
          var profile = p || {};
          var full = profile.full_name || "";
          var parts = String(full).trim().split(/\s+/).filter(Boolean);
          profileData.profile = {
            name: full,
            role: ACCOUNT[profile.account_type] || profile.account_type || "",
            location: profile.location || "",
            avatarUrl: profile.avatar_url || "",
          };
          profileData.personal = {
            firstName: parts.length ? parts[0] : "",
            lastName: parts.length > 1 ? parts.slice(1).join(" ") : "",
            accountType: profile.account_type || "",
            email: profile.email || email || "",
            phone: profile.phone || "",
            bio: profile.bio || "",
          };
          profileData.address = {
            country: profile.country || "",
            cityState: profile.city_state || "",
            postal: profile.postal_code || "",
            tax: profile.tax_id || "",
          };
          var avatarImg = $("#dl-profile-avatar-img");
          var avatarInitials = $("#dl-profile-avatar");
          var avatarUrl = profileData.profile.avatarUrl;
          if (avatarImg && avatarInitials) {
            if (avatarUrl) {
              avatarImg.src = avatarUrl;
              avatarImg.hidden = false;
              avatarInitials.hidden = true;
            } else {
              avatarImg.hidden = true;
              avatarInitials.hidden = false;
              avatarInitials.textContent = (
                parts.length
                  ? parts[0][0] +
                    (parts.length > 1 ? parts[parts.length - 1][0] : "")
                  : (email || "?")[0]
              ).toUpperCase();
            }
          }
          ["profile", "personal", "address"].forEach(renderCard);
        }

        function emptyStr(v) {
          return v == null || String(v).trim() === "" ? "\u2014" : String(v);
        }

        function deriveProfileValues() {
          var p = profileData.personal || {};
          var a = profileData.address || {};
          var name = (p.firstName || "") + (p.lastName ? " " + p.lastName : "");
          var role = profileData.profile.role || p.accountType || "";
          var loc = [a.country, a.cityState, a.postal]
            .filter(function (v) {
              return v;
            })
            .join(", ");
          return {
            name: name || profileData.profile.name || "",
            role: role,
            location: loc || profileData.profile.location || "",
            avatarUrl: profileData.profile.avatarUrl || "",
          };
        }

        function renderCard(card) {
          var el = document.querySelector('[data-card="' + card + '"]');
          if (!el) return;
          var values = profileData[card] || {};
          if (card === "profile") {
            values = deriveProfileValues();
          }
          // Card 1 has no .dl-profile-read wrapper, so render its
          // header values separately. This fixes the em dashes in the
          // profile header even though the account data has loaded.
          if (card === "profile") {
            el.querySelectorAll(".dl-profile-info [data-value]").forEach(
              function (node) {
                var key = node.getAttribute("data-value");
                node.textContent = emptyStr(values[key]);
              },
            );
          } else {
            el.querySelectorAll(".dl-profile-read [data-value]").forEach(
              function (node) {
                var key = node.getAttribute("data-value");
                node.textContent = emptyStr(values[key]);
              },
            );
          }
          el.querySelectorAll(
            ".dl-profile-inputs [data-value], .dl-profile-edit [data-value]",
          ).forEach(function (input) {
            var key = input.getAttribute("data-value");
            var v = values[key];
            input.value = v == null ? "" : v;
          });
          if (card === "profile") {
            var avatarImg = $("#dl-profile-avatar-img");
            var avatarInitials = $("#dl-profile-avatar");
            if (avatarImg && avatarInitials) {
              if (values.avatarUrl) {
                avatarImg.src = values.avatarUrl;
                avatarImg.hidden = false;
                avatarInitials.hidden = true;
              } else {
                avatarImg.hidden = true;
                avatarInitials.hidden = false;
              }
            }
          }
        }

        function openEdit(card) {
          if (editing && editing !== card) {
            closeEdit(editing);
          }
          editing = card;
          var el = document.querySelector('[data-card="' + card + '"]');
          if (!el) return;
          var read = el.querySelector(".dl-profile-read");
          var inputs =
            el.querySelector(".dl-profile-inputs") ||
            el.querySelector(".dl-profile-edit");
          var btn = el.querySelector("[data-btn-edit]");
          var saveZone = el.querySelector(".dl-edit-actions");
          if (read) read.hidden = true;
          if (inputs) inputs.hidden = false;
          if (btn) btn.hidden = true;
          if (saveZone) saveZone.hidden = false;
          var first =
            inputs &&
            (inputs.querySelector("input, textarea") ||
              inputs.querySelector("[data-btn-save]"));
          if (first) first.focus();
        }

        function closeEdit(card) {
          var el = document.querySelector('[data-card="' + card + '"]');
          if (!el) return;
          var read = el.querySelector(".dl-profile-read");
          var inputs =
            el.querySelector(".dl-profile-inputs") ||
            el.querySelector(".dl-profile-edit");
          var btn = el.querySelector("[data-btn-edit]");
          var saveZone = el.querySelector(".dl-edit-actions");
          if (read) read.hidden = false;
          if (inputs) inputs.hidden = true;
          if (btn) btn.hidden = false;
          if (saveZone) saveZone.hidden = true;
          editing = null;
          renderCard(card);
        }

        function saveCard(card) {
          var el = document.querySelector('[data-card="' + card + '"]');
          if (!el) return;
          var inputs =
            el.querySelector(".dl-profile-inputs") ||
            el.querySelector(".dl-profile-edit");
          var values = profileData[card] || {};
          inputs.querySelectorAll("[data-value]").forEach(function (input) {
            var key = input.getAttribute("data-value");
            values[key] = input.value;
          });
          if (card === "profile") {
            // Write card 1 edits back to cards 2 & 3 so they stay the same.
            var full = String(values.name || "")
              .trim()
              .split(/\s+/)
              .filter(Boolean);
            profileData.personal.firstName = full.length ? full[0] : "";
            profileData.personal.lastName =
              full.length > 1 ? full.slice(1).join(" ") : "";
            profileData.personal.accountType = values.role || "";
            profileData.address.cityState = values.location || "";
          }
          profileData[card] = values;

          var saveBtn = el.querySelector("[data-btn-save]");
          var originalBtnText = saveBtn ? saveBtn.textContent : "";
          if (saveBtn) {
            saveBtn.disabled = true;
            saveBtn.textContent = "Saving…";
          }

          persistProfile(card).then(function (success) {
            if (saveBtn) {
              saveBtn.disabled = false;
              saveBtn.textContent = originalBtnText;
            }
            if (success) {
              closeEdit(card);
              renderCard("profile");
              toast("Changes saved successfully.");
            } else {
              // Keep edit mode open so the user can retry without losing input.
              toast("Failed to save changes. Please try again.", true);
            }
          });
        }

        async function persistProfile(card) {
          if (typeof sb === "undefined" || !sb) {
            toast("Supabase is not configured.", true);
            return false;
          }
          try {
            var res = await sb.auth.getUser();
            var id = res && res.data && res.data.user && res.data.user.id;
            if (!id) {
              toast("No authenticated user found.", true);
              return false;
            }

            // Only send the fields for the card being saved. This prevents
            // accidentally overwriting unrelated profile data (e.g. saving the
            // Address card must not touch name, email, phone, bio, or avatar).
            var patch = { id: id };

            if (card === "address") {
              patch.country = profileData.address.country || null;
              patch.city_state = profileData.address.cityState || null;
              patch.postal_code = profileData.address.postal || null;
              patch.tax_id = profileData.address.tax || null;
            } else if (card === "personal") {
              patch.full_name =
                (profileData.personal.firstName || "") +
                  (profileData.personal.lastName
                    ? " " + profileData.personal.lastName
                    : "") || null;
              patch.account_type =
                profileData.personal.accountType || profileData.profile.role;
              patch.email = profileData.personal.email || null;
              patch.phone = profileData.personal.phone || null;
              patch.bio = profileData.personal.bio || null;
            } else if (card === "profile") {
              patch.full_name =
                (profileData.personal.firstName || "") +
                  (profileData.personal.lastName
                    ? " " + profileData.personal.lastName
                    : "") || null;
              patch.account_type =
                profileData.personal.accountType || profileData.profile.role;
              patch.location =
                profileData.address.cityState || profileData.profile.location;
              patch.email = profileData.personal.email || null;
              patch.phone = profileData.personal.phone || null;
              patch.bio = profileData.personal.bio || null;
              patch.country = profileData.address.country || null;
              patch.city_state = profileData.address.cityState || null;
              patch.postal_code = profileData.address.postal || null;
              patch.tax_id = profileData.address.tax || null;
              patch.avatar_url = profileData.profile.avatarUrl || null;
            }

            await sb.from("profiles").upsert(patch, { onConflict: "id" });
            return true;
          } catch (e) {
            console.error("Profile save failed:", e);
            toast(
              "Database error: " + (e && e.message ? e.message : String(e)),
              true,
            );
            return false;
          }
        }
        async function loadUser() {
          try {
            if (typeof sb === "undefined" || !sb.auth) return;
            var res = await sb.auth.getUser();
            var user = res && res.data && res.data.user;
            if (!user) return;
            var profile = null;
            try {
              var pr = await sb
                .from("profiles")
                .select("*")
                .eq("id", user.id)
                .maybeSingle();
              profile = pr && pr.data;
            } catch (e) {}
            var name =
              (profile && profile.full_name) ||
              (user.user_metadata && user.user_metadata.full_name) ||
              "";
            try {
              paintUser(
                name,
                user.email,
                profile && profile.avatar_url ? profile.avatar_url : null,
              );
            } catch (e) {}
            try {
              paintProfile(
                profile || {
                  full_name: name,
                  email: user.email,
                  phone: user.user_metadata && user.user_metadata.phone,
                  account_type:
                    user.user_metadata && user.user_metadata.account_type,
                },
                user.email,
              );
            } catch (e) {
              console.error("paintProfile failed:", e);
            }
          } catch (e) {
            $("#dl-user").innerHTML =
              '<div class="dl-avatar">?</div><div class="dl-user-text"><span class="dl-user-name">Member</span></div>';
          }
        }

        /* ---------- Editable profile actions ---------- */
        document.addEventListener("click", function (e) {
          var btn = e.target.closest("button");
          if (!btn) return;
          var card = btn.getAttribute("data-card");
          if (!card) return;
          if (btn.matches("[data-btn-edit]")) {
            e.preventDefault();
            openEdit(card);
          } else if (btn.matches("[data-btn-save]")) {
            e.preventDefault();
            saveCard(card);
          } else if (btn.matches("[data-btn-cancel]")) {
            e.preventDefault();
            closeEdit(card);
          }
        });
        document.addEventListener("keydown", function (e) {
          if (e.key === "Escape" && editing) {
            closeEdit(editing);
          }
        });

        /* ---------- Profile picture upload ---------- */
        var pendingAvatarFile = null;
        var pendingAvatarUrl = null;

        function initAvatarUpload() {
          var wrap = $("#dl-profile-avatar-wrap");
          var uploadBtn = $("#dl-btn-upload-avatar");
          var uploadZone = $("#dl-avatar-upload");
          var fileInput = $("#dl-avatar-file");
          var previewImg = $("#dl-avatar-preview");
          var previewInitials = $("#dl-avatar-preview-initials");
          var saveBtn = $("#dl-btn-save-picture");
          var cancelBtn = $("#dl-btn-cancel-picture");
          var removeBtn = $("#dl-btn-remove-picture");
          var avatarImg = $("#dl-profile-avatar-img");
          var avatarInitials = $("#dl-profile-avatar");

          if (!wrap || !uploadBtn || !uploadZone || !fileInput) return;

          // Clicking the portrait or its camera icon opens the portrait editor.
          wrap.addEventListener("click", function (e) {
            if (e.target.closest(".dl-avatar-actions")) return;
            openAvatarDialog();
          });

          uploadBtn.addEventListener("click", function (e) {
            e.preventDefault();
            e.stopPropagation();
            openAvatarDialog();
          });

          $("#dl-crop-upload").addEventListener("click", function () {
            fileInput.click();
          });

          fileInput.addEventListener("change", function () {
            var file = fileInput.files && fileInput.files[0];
            if (!file) return;
            var allowed = ["image/jpeg", "image/png", "image/webp"];
            if (!allowed.includes(file.type)) {
              toast(
                "Unsupported file type. Please use JPG, PNG, or WEBP.",
                true,
              );
              fileInput.value = "";
              return;
            }
            if (file.size > 5 * 1024 * 1024) {
              toast("Image too large. Maximum size is 5MB.", true);
              fileInput.value = "";
              return;
            }
            openAvatarCropper(file);
          });

          cancelBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            pendingAvatarFile = null;
            pendingAvatarUrl = null;
            URL.revokeObjectURL(previewImg.src);
            previewImg.src = "";
            previewImg.hidden = true;
            previewInitials.hidden = false;
            uploadZone.hidden = true;
            saveBtn.hidden = true;
            cancelBtn.hidden = true;
            removeBtn.hidden =
              !avatarImg.hidden && avatarImg.src ? false : true;
            fileInput.value = "";
          });

          removeBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            doRemoveAvatar();
          });

          saveBtn.addEventListener("click", function (e) {
            e.stopPropagation();
            if (!pendingAvatarFile) return;
            doUploadAvatar();
          });
        }

        /* ---------- Profile picture crop dialog ---------- */
        var avatarCropper = null;
        var cropObjectUrl = null;

        function openAvatarDialog() {
          var modal = $("#dl-crop-modal");
          var image = $("#dl-crop-image");
          var currentAvatar = $("#dl-profile-avatar-img");
          var preview = $("#dl-crop-preview");
          var placeholder = $("#dl-crop-placeholder");
          if (avatarCropper) {
            avatarCropper.destroy();
            avatarCropper = null;
          }
          if (cropObjectUrl) {
            URL.revokeObjectURL(cropObjectUrl);
            cropObjectUrl = null;
          }
          image.onload = null;
          image.removeAttribute("src");
          image.style.display = "none";
          placeholder.hidden = false;
          if (currentAvatar && !currentAvatar.hidden && currentAvatar.src) {
            image.src = currentAvatar.src;
            image.style.display = "block";
            placeholder.hidden = true;
            preview.src = currentAvatar.src;
            preview.hidden = false;
            $("#dl-crop-preview-initials").hidden = true;
          } else {
            preview.removeAttribute("src");
            preview.hidden = true;
            $("#dl-crop-preview-initials").hidden = false;
          }
          $("#dl-crop-save").disabled = true;
          $("#dl-crop-zoom").value = 0;
          modal.classList.add("open");
        }

        function closeAvatarCropper() {
          if (avatarCropper) {
            avatarCropper.destroy();
            avatarCropper = null;
          }
          if (cropObjectUrl) {
            URL.revokeObjectURL(cropObjectUrl);
            cropObjectUrl = null;
          }
          $("#dl-crop-modal").classList.remove("open");
          $("#dl-crop-image").onload = null;
          $("#dl-crop-image").removeAttribute("src");
          $("#dl-crop-image").style.display = "none";
          $("#dl-crop-placeholder").hidden = false;
          $("#dl-avatar-file").value = "";
          $("#dl-crop-save").disabled = true;
        }

        function openAvatarCropper(file) {
          if (typeof Cropper === "undefined") {
            toast(
              "The photo editor could not load. Check your internet connection and try again.",
              true,
            );
            $("#dl-avatar-file").value = "";
            return;
          }
          var image = $("#dl-crop-image");
          var preview = $("#dl-crop-preview");
          var placeholder = $("#dl-crop-placeholder");
          if (avatarCropper) {
            avatarCropper.destroy();
            avatarCropper = null;
          }
          if (cropObjectUrl) URL.revokeObjectURL(cropObjectUrl);
          cropObjectUrl = URL.createObjectURL(file);
          image.onload = function () {
            image.style.display = "block";
            placeholder.hidden = true;
            avatarCropper = new Cropper(image, {
              aspectRatio: 1,
              viewMode: 1,
              dragMode: "move",
              autoCropArea: 0.9,
              responsive: true,
              background: false,
              guides: true,
              center: true,
              highlight: false,
              cropBoxMovable: true,
              cropBoxResizable: true,
              toggleDragModeOnDblclick: false,
              ready: function () {
                $("#dl-crop-save").disabled = false;
                var canvas = avatarCropper.getCroppedCanvas({
                  width: 120,
                  height: 120,
                });
                if (canvas) {
                  preview.src = canvas.toDataURL("image/jpeg", 0.85);
                  preview.hidden = false;
                  $("#dl-crop-preview-initials").hidden = true;
                }
              },
              crop: function () {
                if (!avatarCropper) return;
                var canvas = avatarCropper.getCroppedCanvas({
                  width: 120,
                  height: 120,
                });
                if (canvas) {
                  preview.src = canvas.toDataURL("image/jpeg", 0.85);
                  preview.hidden = false;
                  $("#dl-crop-preview-initials").hidden = true;
                }
              },
            });
            $("#dl-crop-zoom").value = 0;
          };
          image.src = cropObjectUrl;
        }

        $("#dl-crop-zoom").addEventListener("input", function () {
          if (avatarCropper)
            avatarCropper.zoomTo(0.5 + (Number(this.value) / 100) * 1.5);
        });
        $("#dl-crop-reset").addEventListener("click", function () {
          if (avatarCropper) avatarCropper.reset();
          $("#dl-crop-zoom").value = 0;
        });
        $("#dl-crop-close").addEventListener("click", closeAvatarCropper);
        $("#dl-crop-cancel").addEventListener("click", closeAvatarCropper);
        $("#dl-crop-modal").addEventListener("click", function (e) {
          if (e.target === this) closeAvatarCropper();
        });
        document.addEventListener("keydown", function (e) {
          if (
            e.key === "Escape" &&
            $("#dl-crop-modal").classList.contains("open")
          )
            closeAvatarCropper();
        });
        $("#dl-crop-save").addEventListener("click", function () {
          if (!avatarCropper) return;
          var button = this;
          button.disabled = true;
          button.textContent = "Preparing…";
          avatarCropper
            .getCroppedCanvas({
              width: 600,
              height: 600,
              imageSmoothingEnabled: true,
              imageSmoothingQuality: "high",
              fillColor: "#ffffff",
            })
            .toBlob(
              function (blob) {
                button.disabled = false;
                button.textContent = "Save";
                if (!blob) {
                  toast(
                    "Could not crop this image. Please try another photo.",
                    true,
                  );
                  return;
                }
                pendingAvatarFile = new File(
                  [blob],
                  "profile-" + Date.now() + ".jpg",
                  {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  },
                );
                closeAvatarCropper();
                doUploadAvatar();
              },
              "image/jpeg",
              0.9,
            );
        });

        async function doUploadAvatar() {
          if (!pendingAvatarFile) return;
          var saveBtn = $("#dl-btn-save-picture");
          var originalText = saveBtn.textContent;
          saveBtn.disabled = true;
          saveBtn.textContent = "Uploading…";

          try {
            var res = await sb.auth.getUser();
            var id = res && res.data && res.data.user && res.data.user.id;
            if (!id) {
              toast("No authenticated user found.", true);
              saveBtn.disabled = false;
              saveBtn.textContent = originalText;
              return;
            }

            var fileExt =
              pendingAvatarFile.type === "image/png"
                ? "png"
                : pendingAvatarFile.type === "image/webp"
                  ? "webp"
                  : "jpg";
            var uniqueName =
              id +
              "/" +
              Date.now() +
              "-" +
              Math.random().toString(36).substring(2, 10) +
              "." +
              fileExt;

            // Upload to Supabase Storage
            var { data: uploadData, error: uploadError } = await sb.storage
              .from("profile-pictures")
              .upload(uniqueName, pendingAvatarFile, {
                cacheControl: "3600",
                upsert: false,
              });

            if (uploadError) {
              throw uploadError;
            }

            // Get public URL
            var { data: urlData } = sb.storage
              .from("profile-pictures")
              .getPublicUrl(uniqueName);
            var publicUrl = urlData.publicUrl;

            // Update profile record
            var { error: dbError } = await sb
              .from("profiles")
              .upsert({ id: id, avatar_url: publicUrl }, { onConflict: "id" });

            if (dbError) {
              throw dbError;
            }

            // Update UI immediately
            profileData.profile.avatarUrl = publicUrl;
            var avatarImg = $("#dl-profile-avatar-img");
            var avatarInitials = $("#dl-profile-avatar");
            if (avatarImg && avatarInitials) {
              avatarImg.src = publicUrl;
              avatarImg.hidden = false;
              avatarInitials.hidden = true;
            }

            // Update sidebar avatar
            updateSidebarAvatar(publicUrl);

            // Clear upload UI
            pendingAvatarFile = null;
            pendingAvatarUrl = null;
            URL.revokeObjectURL($("#dl-avatar-preview").src);
            $("#dl-avatar-preview").src = "";
            $("#dl-avatar-preview").hidden = true;
            $("#dl-avatar-preview-initials").hidden = false;
            $("#dl-avatar-upload").hidden = true;
            $("#dl-btn-save-picture").hidden = true;
            $("#dl-btn-cancel-picture").hidden = true;
            $("#dl-btn-remove-picture").hidden = false;
            $("#dl-avatar-file").value = "";

            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
            toast("Profile picture updated.");
          } catch (e) {
            console.error("Avatar upload failed:", e);
            toast(
              "Upload failed: " + (e && e.message ? e.message : String(e)),
              true,
            );
            saveBtn.disabled = false;
            saveBtn.textContent = originalText;
          }
        }

        async function doRemoveAvatar() {
          try {
            var res = await sb.auth.getUser();
            var id = res && res.data && res.data.user && res.data.user.id;
            if (!id) {
              toast("No authenticated user found.", true);
              return;
            }

            // Clear avatar_url in profiles
            var { error: dbError } = await sb
              .from("profiles")
              .upsert({ id: id, avatar_url: null }, { onConflict: "id" });

            if (dbError) {
              throw dbError;
            }

            // Update UI
            profileData.profile.avatarUrl = "";
            var avatarImg = $("#dl-profile-avatar-img");
            var avatarInitials = $("#dl-profile-avatar");
            if (avatarImg && avatarInitials) {
              avatarImg.hidden = true;
              avatarInitials.hidden = false;
            }

            // Update sidebar avatar
            updateSidebarAvatar(null);

            // Clear upload UI
            pendingAvatarFile = null;
            pendingAvatarUrl = null;
            $("#dl-avatar-preview").src = "";
            $("#dl-avatar-preview").hidden = true;
            $("#dl-avatar-preview-initials").hidden = false;
            $("#dl-avatar-upload").hidden = true;
            $("#dl-btn-save-picture").hidden = true;
            $("#dl-btn-cancel-picture").hidden = true;
            $("#dl-btn-remove-picture").hidden = true;
            $("#dl-avatar-file").value = "";

            toast("Profile picture removed.");
          } catch (e) {
            console.error("Avatar removal failed:", e);
            toast(
              "Failed to remove picture: " +
                (e && e.message ? e.message : String(e)),
              true,
            );
          }
        }

        function updateSidebarAvatar(avatarUrl) {
          var sidebarUser = $("#dl-user");
          if (!sidebarUser) return;
          var nameEl = sidebarUser.querySelector(".dl-user-name");
          var emailEl = sidebarUser.querySelector(".dl-user-email");
          var displayName = nameEl ? nameEl.textContent : "Member";
          var email = emailEl ? emailEl.textContent : "";
          paintUser(displayName, email, avatarUrl);
        }

        initAvatarUpload();

        route();
        doRefresh();
        loadUser();
      })();
    
