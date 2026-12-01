/* LandLink conversation page (reply.html) — two-way chat for one inquiry.
   Participants: the client who sent it, the listing owner, the assigned agent, administrators.
   Features: live updates (Realtime) with polling fallback, de-duplicated messages, optimistic send
   with retry, day separators + grouping, unread jump pill, quick replies for staff, open/close,
   offline banner. Roles are enforced by the database (supabase/migrations/006_chat.sql). */
(() => {
  "use strict";
  const $ = (s) => document.querySelector(s);
  const el = {
    log: $("#chat-messages"), input: $("#chat-input"), send: $("#chat-send"), status: $("#chat-status"),
    name: $("#chat-name"), sub: $("#chat-sub"), avatar: $("#chat-avatar"), pill: $("#chat-pill"),
    toggle: $("#chat-toggle"), banner: $("#chat-banner"), jump: $("#chat-jump"), jumpLabel: $("#chat-jump-label"),
    quick: $("#chat-quick"), closed: $("#chat-closed"), count: $("#chat-count"), back: $("#chat-back"),
  };
  if (!el.log) return;

  const esc = (s) => (window.llEscape ? window.llEscape(s) : String(s ?? ""));
  const MAX = 2000;
  const GROUP_MS = 5 * 60 * 1000;
  const STATUS_LABEL = { new: "New", replied: "Replied", closed: "Closed" };

  const state = {
    id: null, me: null, profile: null, inq: null, listing: null, agent: null,
    role: "client", staff: false, status: "new", msgs: [], seen: new Set(),
    last: null, lastDay: "", live: false, unread: 0, hiddenUnread: 0, baseTitle: document.title, channel: null, poll: null,
  };

  /* ------------------------------------------------------------------ helpers */
  const initials = (n) => String(n || "?").split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const timeOf = (iso) => new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const dayKey = (iso) => new Date(iso).toDateString();
  function dayLabel(iso) {
    const d = new Date(iso), now = new Date();
    const diff = Math.round((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
    if (diff === 0) return "Today";
    if (diff === 1) return "Yesterday";
    return d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: d.getFullYear() === now.getFullYear() ? undefined : "numeric" });
  }
  function linkify(text) {
    return esc(text).replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)"'])/g, '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>');
  }
  const nearBottom = () => el.log.scrollHeight - el.log.scrollTop - el.log.clientHeight < 90;
  const toBottom = (smooth = true) => el.log.scrollTo({ top: el.log.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  const say = (t, isErr) => (el.status.innerHTML = t ? `<span class="${isErr ? "err" : ""}">${esc(t)}</span>` : "");
  const banner = (t) => {
    el.banner.textContent = t || "";
    el.banner.classList.toggle("show", !!t);
  };

  function senderLabel(m) {
    switch (m.sender) {
      case "client": return { name: state.inq?.name || "Client", role: "Client" };
      case "agent": return { name: state.agent?.full_name || "Agent", role: "Agent" };
      case "owner": return { name: "Property owner", role: "" };
      case "admin": return { name: "LandLink team", role: "" };
      default: return { name: "Message", role: "" };
    }
  }
  function isMine(m) {
    if (m.sender_id) return m.sender_id === state.me.id;
    if (m.id === "inquiry") return state.inq?.user_id === state.me.id;
    return m.sender === state.role; // legacy rows without sender_id
  }
  function avatarFor(m) {
    if (m.sender === "agent" && state.agent?.photo_url) return `<img src="${esc(state.agent.photo_url)}" alt="">`;
    return esc(initials(senderLabel(m).name));
  }

  /* ------------------------------------------------------------------ rendering */
  function bubbleHTML(m, { first, mine }) {
    const lab = senderLabel(m);
    const showWho = first && !mine;
    const meta = m._state === "failed"
      ? `<span class="msg-meta"><span>Not sent.</span><button class="msg-retry" type="button" data-retry="${esc(m.id)}">Retry</button></span>`
      : `<span class="msg-meta">${m._state === "sending" ? "Sending…" : esc(timeOf(m.created_at))}</span>`;
    return `<div class="msg-row ${mine ? "out" : ""} ${first ? "gap" : ""} ${m._state || ""}" data-id="${esc(m.id)}">
      ${mine ? "" : `<span class="msg-av ${first ? "" : "ghost"}">${avatarFor(m)}</span>`}
      <div class="msg-col">
        ${showWho ? `<span class="msg-who">${esc(lab.name)}${lab.role ? ` <em>· ${esc(lab.role)}</em>` : ""}</span>` : ""}
        <div class="bubble">${linkify(m.body)}</div>
        ${meta}
      </div></div>`;
  }

  function append(m, animate = true) {
    const mine = isMine(m);
    const day = dayKey(m.created_at);
    let html = "";
    if (day !== state.lastDay) {
      html += `<div class="chat-day">${esc(dayLabel(m.created_at))}</div>`;
      state.lastDay = day;
      state.last = null;
    }
    const key = m.sender_id || m.sender;
    const first = !(state.last && state.last.key === key && new Date(m.created_at) - state.last.t < GROUP_MS);
    state.last = { key, t: new Date(m.created_at) };
    el.log.insertAdjacentHTML("beforeend", html + bubbleHTML(m, { first, mine }));
    if (!animate) el.log.lastElementChild.style.animation = "none";
  }

  function renderAll() {
    el.log.innerHTML = "";
    state.last = null;
    state.lastDay = "";
    state.msgs.forEach((m) => append(m, false));
    if (!state.msgs.length) el.log.innerHTML = `<div class="chat-empty"><strong>No messages yet</strong>Say hello to get the conversation started.</div>`;
    toBottom(false);
  }

  function setStatus(s) {
    state.status = s;
    el.pill.hidden = false;
    el.pill.dataset.status = s;
    el.pill.textContent = STATUS_LABEL[s] || s;
    el.closed.hidden = s !== "closed";
    if (state.staff) el.toggle.textContent = s === "closed" ? "Reopen" : "Close";
  }

  function renderHeader() {
    const inq = state.inq, l = state.listing;
    if (state.staff) {
      el.name.textContent = inq.name;
      const bits = [inq.subject];
      if (l?.title) bits.push(l.title);
      el.sub.innerHTML = `${esc(bits.join(" · "))} · <a href="mailto:${esc(inq.email)}">${esc(inq.email)}</a>${inq.phone ? ` · <a href="tel:${esc(String(inq.phone).replace(/[^\d+]/g, ""))}">${esc(inq.phone)}</a>` : ""}`;
      el.avatar.textContent = initials(inq.name);
      el.toggle.hidden = false;
    } else {
      const who = state.agent?.full_name || "LandLink";
      el.name.textContent = who;
      el.sub.textContent = l?.title ? `Re: ${l.title}` : inq.subject;
      if (state.agent?.photo_url) el.avatar.innerHTML = `<img src="${esc(state.agent.photo_url)}" alt="">`;
      else el.avatar.textContent = initials(who);
    }
    document.title = `${el.name.textContent} | LandLink`;
    state.baseTitle = document.title;
    setStatus(inq.status || "new");

    // Back / close
    if (window.opener) {
      el.back.href = "#";
      el.back.setAttribute("aria-label", "Close");
      el.back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>';
      el.back.addEventListener("click", (e) => { e.preventDefault(); window.close(); });
    } else {
      el.back.href = !state.staff ? "messages.html" : state.role === "admin" ? "admin.html" : state.role === "agent" ? "agent.html" : "dashboard.html";
    }
  }

  function renderQuick() {
    if (!state.staff) return;
    const t = state.listing?.title || "this property";
    const first = (state.inq?.name || "").split(" ")[0] || "there";
    const items = [
      [`Thanks`, `Hi ${first}, thanks for your interest in ${t}. I'll get back to you shortly.`],
      [`Still available`, `Hi ${first}, ${t} is still available. When would you like to schedule a viewing?`],
      [`Documents`, `I can share the property documents for ${t}. Could you confirm the best email to send them to?`],
      [`Viewing hours`, `Viewings are available Monday to Saturday, 9:00 AM to 5:00 PM. Which day works for you?`],
    ];
    el.quick.hidden = false;
    el.quick.innerHTML = items.map(([label, text], i) => `<button type="button" data-q="${i}">${esc(label)}</button>`).join("");
    el.quick.onclick = (e) => {
      const b = e.target.closest("[data-q]");
      if (!b) return;
      el.input.value = items[b.dataset.q][1];
      onInput();
      el.input.focus();
    };
  }

  /* ------------------------------------------------------------------ data */
  async function load() {
    const { data: inq, error } = await sb
      .from("inquiries")
      .select("*, listings(title, location, owner_id, agent_id)")
      .eq("id", state.id)
      .single();
    if (error) throw error;
    state.inq = inq;
    state.listing = inq.listings;

    const [{ data: prof }, agentRes] = await Promise.all([
      sb.from("profiles").select("role, full_name").eq("id", state.me.id).maybeSingle(),
      state.listing?.agent_id
        ? sb.from("agents").select("id, full_name, photo_url, user_id").eq("id", state.listing.agent_id).maybeSingle()
        : Promise.resolve({ data: null }),
    ]);
    state.profile = prof;
    state.agent = agentRes.data;
    state.role = prof?.role === "admin" ? "admin"
      : state.agent?.user_id === state.me.id ? "agent"
      : state.listing?.owner_id === state.me.id ? "owner" : "client";
    state.staff = state.role !== "client";

    const { data: replies, error: re } = await sb.from("inquiry_replies").select("*").eq("inquiry_id", state.id).order("created_at", { ascending: true });
    if (re) throw re;

    state.msgs = [{ id: "inquiry", sender: "client", sender_id: inq.user_id, body: inq.message, created_at: inq.created_at }];
    state.seen.add("inquiry");
    (replies || []).forEach((r) => {
      state.msgs.push(r);
      state.seen.add(r.id);
    });
  }

  async function poll() {
    if (document.hidden || state.live || !state.id) return;
    const since = state.msgs[state.msgs.length - 1]?.created_at;
    const { data } = await sb.from("inquiry_replies").select("*").eq("inquiry_id", state.id).gt("created_at", since || "1970-01-01").order("created_at");
    (data || []).forEach(onIncoming);
  }

  function subscribe() {
    state.channel = sb
      .channel("chat-" + state.id)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "inquiry_replies", filter: "inquiry_id=eq." + state.id }, (p) => onIncoming(p.new))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "inquiries", filter: "id=eq." + state.id }, (p) => setStatus(p.new.status))
      .subscribe((s) => {
        state.live = s === "SUBSCRIBED";
        if (navigator.onLine) banner(state.live ? "" : "Reconnecting… new messages may be delayed.");
      });
    state.poll = setInterval(poll, 12000);
  }

  /* ------------------------------------------------------------------ incoming + sending */
  function onIncoming(m) {
    if (!m || state.seen.has(m.id)) return;
    state.seen.add(m.id);
    // Our own message may arrive via Realtime before the insert call resolves: drop its pending bubble.
    if (m.sender_id === state.me.id) {
      const pending = el.log.querySelector(".msg-row.sending");
      if (pending && pending.querySelector(".bubble")?.textContent.trim() === String(m.body).trim()) {
        pending.remove();
        state.msgs = state.msgs.filter((x) => !(x._state === "sending" && x.body.trim() === String(m.body).trim()));
      }
    }
    el.log.querySelector(".chat-empty")?.remove();
    const stick = nearBottom() || isMine(m);
    state.msgs.push(m);
    append(m);
    if (stick) toBottom();
    else {
      state.unread++;
      el.jumpLabel.textContent = state.unread === 1 ? "1 new message" : `${state.unread} new messages`;
      el.jump.classList.add("show");
    }
    if (document.hidden && !isMine(m)) {
      state.hiddenUnread++;
      document.title = `(${state.hiddenUnread}) ${state.baseTitle}`;
    }
  }

  async function sendBody(body, tempId) {
    const temp = tempId ? state.msgs.find((x) => x.id === tempId) : null;
    const msg = temp || { id: "tmp-" + crypto.randomUUID(), sender: state.role, sender_id: state.me.id, body, created_at: new Date().toISOString(), _state: "sending" };
    if (!temp) {
      el.log.querySelector(".chat-empty")?.remove();
      state.msgs.push(msg);
      append(msg);
      toBottom();
    } else {
      msg._state = "sending";
      const row = el.log.querySelector(`[data-id="${CSS.escape(msg.id)}"]`);
      if (row) row.className = "msg-row out sending";
      row?.querySelector(".msg-meta") && (row.querySelector(".msg-meta").textContent = "Sending…");
    }
    try {
      const { data, error } = await sb.from("inquiry_replies").insert({ inquiry_id: state.id, sender: state.role, body }).select().single();
      if (error) throw error;
      const node = el.log.querySelector(`[data-id="${CSS.escape(msg.id)}"]`);
      if (state.seen.has(data.id)) {
        node?.remove(); // Realtime already rendered the real one
        state.msgs = state.msgs.filter((x) => x.id !== msg.id);
      } else {
        state.seen.add(data.id);
        Object.assign(msg, data, { _state: "" });
        if (node) {
          node.dataset.id = data.id;
          node.classList.remove("sending");
          const meta = node.querySelector(".msg-meta");
          if (meta) meta.textContent = timeOf(data.created_at);
        }
      }
      if (state.status !== "new" && !state.staff) setStatus("new"); // a client follow-up reopens it (set by the database trigger)
      else if (state.staff && state.status === "new") setStatus("replied");
      say("");
    } catch (err) {
      console.error("Send failed:", err);
      msg._state = "failed";
      const node = el.log.querySelector(`[data-id="${CSS.escape(msg.id)}"]`);
      if (node) {
        node.className = "msg-row out failed";
        node.querySelector(".msg-meta").innerHTML = `<span>Not sent.</span><button class="msg-retry" type="button" data-retry="${esc(msg.id)}">Retry</button>`;
      }
      say(/policy|permission|denied|rls/i.test(err.message || "") ? "You don't have permission to post here. Ask an administrator to run the chat migration." : "Couldn't send. Check your connection and retry.", true);
    }
  }

  function onSend() {
    const body = el.input.value.trim();
    if (!body || el.send.disabled) return;
    el.input.value = "";
    onInput();
    el.input.focus();
    sendBody(body.slice(0, MAX));
  }

  /* ------------------------------------------------------------------ UI events */
  function onInput() {
    el.input.style.height = "auto";
    el.input.style.height = Math.min(el.input.scrollHeight, 140) + "px";
    const n = el.input.value.length;
    el.send.disabled = !el.input.value.trim();
    el.count.textContent = n > MAX * 0.75 ? `${n.toLocaleString()} / ${MAX.toLocaleString()}` : "";
  }

  function bind() {
    el.input.addEventListener("input", onInput);
    el.input.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        onSend();
      }
    });
    el.send.addEventListener("click", onSend);
    el.log.addEventListener("scroll", () => {
      if (nearBottom()) {
        state.unread = 0;
        el.jump.classList.remove("show");
      }
    });
    el.jump.addEventListener("click", () => {
      state.unread = 0;
      el.jump.classList.remove("show");
      toBottom();
    });
    el.log.addEventListener("click", (e) => {
      const r = e.target.closest("[data-retry]");
      if (!r) return;
      const m = state.msgs.find((x) => x.id === r.dataset.retry);
      if (m) sendBody(m.body, m.id);
    });
    el.toggle.addEventListener("click", async () => {
      const next = state.status === "closed" ? "replied" : "closed";
      el.toggle.disabled = true;
      const { error } = await sb.from("inquiries").update({ status: next }).eq("id", state.id);
      el.toggle.disabled = false;
      if (error) return say("Couldn't update the conversation: " + error.message, true);
      setStatus(next);
    });
    window.addEventListener("online", () => { banner(""); poll(); });
    window.addEventListener("offline", () => banner("You're offline. Messages won't send until you reconnect."));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        state.hiddenUnread = 0;
        document.title = state.baseTitle;
        poll();
      }
    });
    window.addEventListener("beforeunload", () => {
      clearInterval(state.poll);
      state.channel?.unsubscribe();
    });
  }

  /* ------------------------------------------------------------------ boot */
  function fail(title, text) {
    el.log.innerHTML = `<div class="chat-empty"><strong>${esc(title)}</strong>${esc(text)}<br><br><button class="chat-quick-btn" onclick="location.reload()" style="padding:8px 16px;border-radius:999px;border:1.5px solid #e2d7c4;background:#fff;font:600 13px Manrope,sans-serif;cursor:pointer">Try again</button></div>`;
    el.name.textContent = "Conversation";
    el.sub.textContent = "";
  }

  document.addEventListener("DOMContentLoaded", async () => {
    bind();
    if (!window.llReady) return fail("Not connected", "Add your Supabase details in assets/js/core/config.js.");
    state.id = new URLSearchParams(location.search).get("inquiry_id");
    if (!state.id) return fail("No conversation selected", "Open a conversation from your messages or dashboard.");

    const { data: auth } = await sb.auth.getUser();
    if (!auth?.user) {
      localStorage.setItem("landlink_return_after_login", location.pathname.split("/").pop() + location.search);
      return (location.href = "login.html");
    }
    state.me = auth.user;

    try {
      await load();
      renderHeader();
      renderQuick();
      renderAll();
      el.input.disabled = false;
      el.input.focus();
      subscribe();
    } catch (err) {
      console.error("Chat load error:", err);
      fail("Couldn't open this conversation", /0 rows|JSON object|not found/i.test(err.message || "") ? "It may not exist, or you don't have access to it." : err.message || "Please try again.");
    }
  });
})();
