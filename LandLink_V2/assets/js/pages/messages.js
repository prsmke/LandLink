/* LandLink "My messages": the inquiries the signed-in user has sent, with the latest message
   of each conversation. Requires supabase/migrations/006_chat.sql (inquiries.user_id + policies). */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const esc = (s) => window.llEscape(s);
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  let threads = [];
  let filter = "all";

  function ago(iso) {
    const s = (Date.now() - new Date(iso)) / 1000;
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    if (s < 604800) return Math.floor(s / 86400) + " d ago";
    return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
  }

  function classify(t) {
    if (t.status === "closed") return "closed";
    return t.last.sender === "client" ? "wait" : "reply";
  }

  function render() {
    const list = threads.filter((t) => filter === "all" || classify(t) === filter);
    $("#thread-list").setAttribute("aria-busy", "false");
    $("#msgs-empty").classList.toggle("hidden", threads.length > 0);
    $("#msgs-tabs").classList.toggle("hidden", threads.length === 0);
    $("#thread-list").innerHTML = list.length
      ? list
          .map((t) => {
            const kind = classify(t);
            const who = t.agent?.full_name || "LandLink";
            const mine = t.last.sender === "client";
            const pill = kind === "closed" ? '<span class="t-pill">Closed</span>' : kind === "wait" ? '<span class="t-pill wait">Waiting for reply</span>' : '<span class="t-pill new">New reply</span>';
            const av = t.agent?.photo_url ? `<img src="${esc(t.agent.photo_url)}" alt="">` : esc(initials(who));
            return `<a class="thread" href="reply.html?inquiry_id=${encodeURIComponent(t.id)}">
              <span class="avatar">${av}</span>
              <div style="min-width:0">
                <h3>${esc(t.subject)}</h3>
                ${t.listings?.title ? `<div class="prop">${esc(t.listings.title)}${t.listings.location ? " · " + esc(t.listings.location) : ""}</div>` : ""}
                <div class="last"><b>${mine ? "You" : esc(who)}:</b> ${esc(t.last.body)}</div>
              </div>
              <div class="side">${pill}<span>${esc(ago(t.last.created_at))}</span></div>
            </a>`;
          })
          .join("")
      : '<div class="empty-state"><strong>Nothing here</strong>No conversations match this filter.</div>';
  }

  document.addEventListener("DOMContentLoaded", async () => {
    if (!window.llReady) {
      $("#thread-list").innerHTML = '<div class="empty-state"><strong>Not connected</strong>Add your Supabase details in assets/js/core/config.js.</div>';
      return;
    }
    const { data: auth } = await sb.auth.getUser();
    if (!auth?.user) {
      localStorage.setItem("landlink_return_after_login", "messages.html");
      return (location.href = "login.html");
    }

    $("#msgs-tabs").addEventListener("click", (e) => {
      const b = e.target.closest("[data-f]");
      if (!b) return;
      filter = b.dataset.f;
      $("#msgs-tabs").querySelectorAll("button").forEach((x) => x.setAttribute("aria-pressed", String(x === b)));
      render();
    });

    try {
      const { data: inqs, error } = await sb
        .from("inquiries")
        .select("*, listings(title, location, agent_id)")
        .eq("user_id", auth.user.id)
        .order("created_at", { ascending: false });
      if (error) throw error;
      if (!inqs?.length) {
        threads = [];
        return render();
      }
      const ids = inqs.map((i) => i.id);
      const agentIds = [...new Set(inqs.map((i) => i.listings?.agent_id).filter(Boolean))];
      const [rep, ag] = await Promise.all([
        sb.from("inquiry_replies").select("inquiry_id, sender, body, created_at").in("inquiry_id", ids).order("created_at", { ascending: false }),
        agentIds.length ? sb.from("agents").select("id, full_name, photo_url").in("id", agentIds) : Promise.resolve({ data: [] }),
      ]);
      const lastBy = {};
      (rep.data || []).forEach((r) => (lastBy[r.inquiry_id] = lastBy[r.inquiry_id] || r)); // newest first
      const agents = Object.fromEntries((ag.data || []).map((a) => [a.id, a]));
      threads = inqs
        .map((i) => ({ ...i, agent: agents[i.listings?.agent_id] || null, last: lastBy[i.id] || { sender: "client", body: i.message, created_at: i.created_at } }))
        .sort((a, b) => new Date(b.last.created_at) - new Date(a.last.created_at));
      render();
    } catch (err) {
      console.error(err);
      $("#thread-list").innerHTML = `<div class="empty-state"><strong>Couldn't load your messages</strong>${esc(/user_id|column/i.test(err.message) ? "Run supabase/migrations/006_chat.sql first." : err.message)}</div>`;
    }
  });
})();
