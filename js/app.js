// AZ Battlezone site: all content comes from /data/*.json.
// To update the site, edit those files (no code changes needed).

const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const $ = sel => document.querySelector(sel);
const parseDate = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const fmtLong = d => d.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric", year: "numeric" });
const today = () => { const t = new Date(); t.setHours(0, 0, 0, 0); return t; };

async function load(name) {
  const res = await fetch(`data/${name}.json`, { cache: "no-cache" });
  if (!res.ok) throw new Error(`Could not load ${name}.json`);
  return res.json();
}

/* ---------- Team / hero ---------- */
function renderTeam(team) {
  document.title = team.name;
  ["brand-name", "team-name", "footer-name"].forEach(id => $("#" + id).textContent = team.name);
  $("#tagline").textContent = team.tagline || "";

  $("#coach-grid").innerHTML = (team.coaches || []).map(c => `
    <div class="card">
      <p class="captain">${esc(c.role)}</p>
      <h3>${esc(c.name)}</h3>
      <p class="muted">${esc(c.bio)}</p>
      ${c.contact ? `<p style="margin-top:.6rem"><a href="mailto:${esc(c.contact)}">${esc(c.contact)}</a></p>` : ""}
    </div>`).join("");

  const ct = team.contact || {}, f = team.homeField || {};
  $("#contact-body").innerHTML = `
    <div class="card"><h3>About us</h3><p class="muted">${esc(team.about)}</p></div>
    <div class="card"><h3>Home field</h3><p>${esc(f.name)}</p><p class="muted">${esc(f.address)}</p>
      ${f.mapUrl ? `<p style="margin-top:.5rem"><a href="${esc(f.mapUrl)}" target="_blank" rel="noopener">Directions</a></p>` : ""}</div>
    <div class="card"><h3>Get in touch</h3>
      ${ct.email ? `<p><a href="mailto:${esc(ct.email)}">${esc(ct.email)}</a></p>` : ""}
      ${ct.phone ? `<p>${esc(ct.phone)}</p>` : ""}
      ${ct.groupChat ? `<p><a href="${esc(ct.groupChat)}" target="_blank" rel="noopener">Join the team chat</a></p>` : ""}
      ${(team.social || []).map(s => `<p><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a></p>`).join("")}
    </div>`;
}

/* ---------- Schedule ---------- */
let allEvents = [];
let countdownTimer;

function icsFor(e) {
  const start = e.date.replace(/-/g, "");
  const endD = parseDate(e.endDate || e.date); endD.setDate(endD.getDate() + 1);
  const end = endD.getFullYear() + String(endD.getMonth() + 1).padStart(2, "0") + String(endD.getDate()).padStart(2, "0");
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//AZ Battlezone//Schedule//EN", "BEGIN:VEVENT",
    `UID:${start}-${e.title.replace(/\W+/g, "")}@azbattlezone`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").split(".")[0]}Z`,
    `DTSTART;VALUE=DATE:${start}`, `DTEND;VALUE=DATE:${end}`,
    `SUMMARY:${e.title}`, `LOCATION:${e.location || ""}`,
    `DESCRIPTION:${[e.time, e.notes].filter(Boolean).join(" - ")}`,
    "END:VEVENT", "END:VCALENDAR"
  ];
  return "data:text/calendar;charset=utf-8," + encodeURIComponent(lines.join("\r\n"));
}

function renderEvents(view = "upcoming") {
  const t = today();
  const list = allEvents
    .filter(e => view === "upcoming" ? parseDate(e.endDate || e.date) >= t : parseDate(e.endDate || e.date) < t)
    .sort((a, b) => view === "upcoming" ? parseDate(a.date) - parseDate(b.date) : parseDate(b.date) - parseDate(a.date));

  $("#event-list").innerHTML = list.length ? list.map(e => {
    const d = parseDate(e.date);
    const range = e.endDate ? `${fmtLong(d)} – ${fmtLong(parseDate(e.endDate))}` : fmtLong(d);
    return `<li class="event">
      <div class="date"><div class="m">${d.toLocaleDateString(undefined, { month: "short" })}</div><div class="d">${d.getDate()}</div></div>
      <div>
        <h3>${esc(e.title)}<span class="tag ${esc(e.type)}">${esc(e.type)}</span></h3>
        <p class="muted">${esc(range)}${e.time ? " · " + esc(e.time) : ""}${e.location ? " · " + esc(e.location) : ""}</p>
        ${e.notes ? `<p>${esc(e.notes)}</p>` : ""}
      </div>
      <a class="ics" href="${icsFor(e)}" download="${esc(e.title.replace(/\W+/g, "-"))}.ics">+ Calendar</a>
    </li>`;
  }).join("") : `<li class="empty">Nothing ${view === "upcoming" ? "scheduled yet" : "here yet"}.</li>`;
}

function renderNextEvent() {
  const t = today();
  const next = allEvents.filter(e => parseDate(e.endDate || e.date) >= t).sort((a, b) => parseDate(a.date) - parseDate(b.date))[0];
  if (!next) return;
  $("#next-event").hidden = false;
  $("#next-title").textContent = next.title;
  $("#next-meta").textContent = [fmtLong(parseDate(next.date)), next.time, next.location].filter(Boolean).join(" · ");

  const target = parseDate(next.date);
  const tick = () => {
    const ms = target - new Date();
    if (ms <= 0) { $("#countdown").innerHTML = `<div><b>Today</b><span>Game on</span></div>`; clearInterval(countdownTimer); return; }
    const d = Math.floor(ms / 864e5), h = Math.floor(ms / 36e5) % 24, m = Math.floor(ms / 6e4) % 60;
    $("#countdown").innerHTML = [[d, "days"], [h, "hrs"], [m, "min"]].map(([n, l]) => `<div><b>${n}</b><span>${l}</span></div>`).join("");
  };
  tick(); countdownTimer = setInterval(tick, 30000);
}

/* ---------- News ---------- */
function renderNews(items) {
  const sorted = [...items].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || parseDate(b.date) - parseDate(a.date));
  $("#news-list").innerHTML = sorted.map(n => `
    <article class="news ${n.pinned ? "pinned" : ""}">
      <time>${fmtLong(parseDate(n.date))}${n.pinned ? " · Pinned" : ""}</time>
      <h3>${esc(n.title)}</h3><p>${esc(n.body)}</p>
    </article>`).join("") || `<p class="empty">No news yet.</p>`;
}

/* ---------- Roster ---------- */
let roster = [], posNames = {}, lines = [], lineFilter = "", rosterSort = "rank";
const posLabel = p => {
  if (!p) return "";
  return String(p).replace(/#/g, "").split(/\s*(or|\/)\s*/).map(x => posNames[x] || x).join(" ").replace(/\s+\/\s+/g, "/");
};
const fmtPos = p => { const s = posLabel(p); return /^\d/.test(s) ? "Pos " + s : s; };

function playerCard(p) {
  const initials = p.name.split(/\s+/).map(w => w[0]).join("").slice(0, 2).toUpperCase();
  const pos = [p.primary && fmtPos(p.primary), p.secondary && fmtPos(p.secondary)].filter(Boolean);
  const stats = [p.classification && `D${p.classification}`, p.points != null && `${p.points} pts`].filter(Boolean);
  return `<div class="card player">
    ${p.number ? `<span class="num">${esc(p.number)}</span>` : ""}
    ${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="">` : `<div class="avatar">${esc(initials)}</div>`}
    ${p.captain ? `<p class="captain">Captain</p>` : ""}
    ${lineBadge(p.line)}
    <h3>${esc(p.name)}</h3>
    <p class="muted">${p.number ? "#" + esc(p.number) : "No number yet"}</p>
    ${pos[0] ? `<p class="pos">${esc(pos[0])}</p>` : ""}
    ${pos[1] ? `<p class="pos2"><span>Alt</span> ${esc(pos[1])}</p>` : ""}
    ${stats.length ? `<p class="stats">${stats.map(s => `<span>${esc(s)}</span>`).join("")}</p>` : ""}
  </div>`;
}

function lineBadge(name) {
  const l = lines.find(x => x.name.toLowerCase() === String(name || "").toLowerCase());
  return l ? `<p class="line-badge" style="--line:${esc(l.color)}">${esc(l.name)} line</p>` : "";
}

function renderLines() {
  if (!lines.length) return;
  const count = n => roster.filter(p => p.status !== "pending" && (p.line || "").toLowerCase() === n.toLowerCase()).length;
  $("#line-cards").innerHTML = `<button class="line-card ${!lineFilter ? "active" : ""}" data-line=""><b>All players</b><small>${roster.filter(p => p.status !== "pending").length} players</small></button>` +
    lines.map(l => { const c = count(l.name); return `
    <button class="line-card ${lineFilter === l.name ? "active" : ""}" data-line="${esc(l.name)}" style="--line:${esc(l.color)}">
      <span class="line-div">${esc(l.division)}</span><b>${esc(l.name)}</b><small>${c ? c + " players" : "Roster coming soon"}</small>
    </button>`; }).join("");
  $("#line-cards").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { lineFilter = b.dataset.line; renderRoster(); }));
}

function renderRoster(sort = rosterSort) {
  rosterSort = sort;
  renderLines();
  const active = roster.filter(p => p.status !== "pending" && (!lineFilter || (p.line || "").toLowerCase() === lineFilter.toLowerCase()));
  const pending = roster.filter(p => p.status === "pending");
  const num = n => n === "" ? Infinity : Number(n) + (n.length > 1 && n.startsWith("0") ? -0.5 / n.length : 0);
  active.sort(sort === "number" ? (a, b) => num(a.number) - num(b.number) : (a, b) => (b.points ?? -1) - (a.points ?? -1));
  $("#roster-count").textContent = `${active.length} players`;
  $("#roster-grid").innerHTML = active.map(playerCard).join("") || `<p class="empty">The ${esc(lineFilter)} line roster hasn't been set yet.</p>`;
  $("#roster-pending").innerHTML = pending.length
    ? `<h3 class="subhead">Pending / joining</h3><div class="card-grid">${pending.map(playerCard).join("")}</div>` : "";
}

/* ---------- Playbook, gear, links ---------- */
function renderCallouts(c) {
  if (!c) { $("#callouts").hidden = true; return; }
  $("#callout-note").textContent = c.note || "";
  const draw = (q = "") => {
    q = q.trim().toLowerCase();
    const html = (c.groups || []).map(g => {
      const calls = g.calls.filter(x => !q || (x.call + " " + x.meaning).toLowerCase().includes(q));
      return calls.length ? `<h4 class="callout-group">${esc(g.name)}</h4><dl class="callout-grid">${calls.map(x =>
        `<div class="callout"><dt>${esc(x.call)}</dt><dd>${esc(x.meaning)}</dd></div>`).join("")}</dl>` : "";
    }).join("");
    $("#callout-groups").innerHTML = html || `<p class="empty">No call matches "${esc(q)}". Speak plain English!</p>`;
  };
  draw();
  $("#callout-search").addEventListener("input", e => draw(e.target.value));
}

function renderResources(r) {
  renderCallouts(r.callouts);
  $("#playbook-list").innerHTML = (r.playbook || []).map(p =>
    `<details><summary>${esc(p.title)}</summary><p>${esc(p.body)}</p></details>`).join("");

  const KEY = "azbz-gear";
  const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
  $("#gear-list").innerHTML = (r.gear || []).map((g, i) =>
    `<li><label><input type="checkbox" data-item="${esc(g)}" ${saved[g] ? "checked" : ""}><span>${esc(g)}</span></label></li>`).join("");
  $("#gear-list").addEventListener("change", e => {
    saved[e.target.dataset.item] = e.target.checked;
    localStorage.setItem(KEY, JSON.stringify(saved));
  });
  $("#gear-reset").addEventListener("click", () => {
    localStorage.removeItem(KEY);
    Object.keys(saved).forEach(k => delete saved[k]);
    document.querySelectorAll("#gear-list input").forEach(i => i.checked = false);
  });

  $("#link-grid").innerHTML = (r.links || []).map(l => `
    <a class="card" href="${esc(l.url)}" target="_blank" rel="noopener">
      <h3>${esc(l.label)}</h3><p class="muted">${esc(l.note || "")}</p>
    </a>`).join("");
}

/* ---------- UI ---------- */
document.querySelectorAll("#roster-sort button").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll("#roster-sort button").forEach(b => b.setAttribute("aria-selected", b === btn));
  renderRoster(btn.dataset.sort);
}));
document.querySelectorAll("#schedule .tabs button").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll("#schedule .tabs button").forEach(b => b.setAttribute("aria-selected", b === btn));
  renderEvents(btn.dataset.view);
}));
$(".menu-btn").addEventListener("click", e => {
  const open = $("#nav").classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", open);
});
document.querySelectorAll("#nav a").forEach(a => a.addEventListener("click", () => $("#nav").classList.remove("open")));

/* ---------- Boot ---------- */
(async () => {
  const run = async (name, fn) => { try { fn(await load(name)); } catch (err) { console.error(err); } };
  await Promise.all([
    run("team", t => { posNames = t.positionNames || {}; lines = t.lines || []; renderTeam(t); }),
    run("events", ev => { allEvents = ev; renderEvents(); renderNextEvent(); }),
    run("announcements", renderNews),
    run("roster", r => { roster = r; renderRoster(); }),
    run("resources", renderResources)
  ]);
  if (roster.length) renderRoster(); // re-render once position names are loaded
})();
