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
  let prev = [];
  const tick = () => {
    const ms = target - new Date();
    if (ms <= 0) { $("#countdown").innerHTML = `<div><b>Today</b><span>Game on</span></div>`; clearInterval(countdownTimer); return; }
    const vals = [Math.floor(ms / 864e5), Math.floor(ms / 36e5) % 24, Math.floor(ms / 6e4) % 60, Math.floor(ms / 1e3) % 60];
    const labels = ["days", "hrs", "min", "sec"];
    if (!prev.length) $("#countdown").innerHTML = labels.map(l => `<div><b></b><span>${l}</span></div>`).join("");
    const bs = $("#countdown").querySelectorAll("b");
    vals.forEach((v, i) => {
      const txt = i ? String(v).padStart(2, "0") : String(v);
      if (prev[i] !== txt) { bs[i].textContent = txt; bs[i].classList.remove("tick"); void bs[i].offsetWidth; bs[i].classList.add("tick"); }
      prev[i] = txt;
    });
  };
  tick(); countdownTimer = setInterval(tick, 1000);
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
let roster = [], posNames = {}, lines = [], lineFilter = "", divFilter = "", rosterSort = "rank", sortDir = 1;
let posFilter = new Set(), useAlt = true, rosterView = localStorage.getItem("azbz-roster-view") || "cards";
const posLabel = p => {
  if (!p) return "";
  return String(p).replace(/#/g, "").split(/\s*(or|\/)\s*/).map(x => posNames[x] || x).join(" ").replace(/\s+\/\s+/g, "/");
};
const fmtPos = p => { const s = posLabel(p); return /^\d/.test(s) ? "Pos " + s : s; };
// "5 or 4" -> [5,4]; "Any" -> all five
const posNums = v => /any/i.test(v || "") ? [1, 2, 3, 4, 5] : (String(v || "").match(/[1-5]/g) || []).map(Number);
const isActive = p => p.status !== "pending";
const onLine = p => !lineFilter || (p.line || "").toLowerCase() === lineFilter.toLowerCase();
const onDiv = p => divFilter === "" || p.classification === divFilter;
// 0 = no match, 2 = primary match, 1 = alt-only match
const posMatch = p => {
  if (!posFilter.size) return 2;
  if (posNums(p.primary).some(n => posFilter.has(n))) return 2;
  return useAlt && posNums(p.secondary).some(n => posFilter.has(n)) ? 1 : 0;
};
const divBadge = (d, cls = "") => d
  ? `<span class="div-badge d${esc(d)} ${cls}" title="Division ${esc(d)}"><small>DIV</small>${esc(d)}</span>`
  : `<span class="div-badge none ${cls}" title="No division yet"><small>DIV</small>–</span>`;

function playerCard(p) {
  const pos = [p.primary && fmtPos(p.primary), p.secondary && fmtPos(p.secondary)].filter(Boolean);
  const alt = posMatch(p) === 1;
  return `<div class="card player${alt ? " alt-match" : ""}">
    ${p.number ? `<span class="num">${esc(p.number)}</span>` : ""}
    ${p.photo ? `<img class="avatar" src="${esc(p.photo)}" alt="">` : divBadge(p.classification, "avatar")}
    ${p.captain ? `<p class="captain">Captain</p>` : ""}
    ${lineBadge(p.line)}
    <h3>${esc(p.name)}</h3>
    <p class="muted">${p.number ? "#" + esc(p.number) : "No number yet"}</p>
    ${pos[0] ? `<p class="pos">${esc(pos[0])}</p>` : ""}
    ${pos[1] ? `<p class="pos2"><span>Alt</span> ${esc(pos[1])}</p>` : ""}
    <p class="stats">${p.photo && p.classification ? `<span>D${esc(p.classification)}</span>` : ""}${p.points != null ? `<span>${esc(p.points)} pts</span>` : ""}${alt ? `<span class="alt-tag">Alt match</span>` : ""}</p>
  </div>`;
}

function lineBadge(name) {
  const l = lines.find(x => x.name.toLowerCase() === String(name || "").toLowerCase());
  return l ? `<p class="line-badge" style="--line:${esc(l.color)}">${esc(l.name)} line</p>` : "";
}

function renderLines() {
  if (!lines.length) return;
  const count = n => roster.filter(p => isActive(p) && (p.line || "").toLowerCase() === n.toLowerCase()).length;
  $("#line-cards").innerHTML = `<button class="line-card ${!lineFilter ? "active" : ""}" data-line=""><b>All players</b><small>${roster.filter(isActive).length} players</small></button>` +
    lines.map(l => { const c = count(l.name); return `
    <button class="line-card ${lineFilter === l.name ? "active" : ""}" data-line="${esc(l.name)}" style="--line:${esc(l.color)}">
      <span class="line-div">${esc(l.division)}</span><b>${esc(l.name)}</b><small>${c ? c + " players" : "Roster coming soon"}</small>
    </button>`; }).join("");
  $("#line-cards").querySelectorAll("button").forEach(b => b.addEventListener("click", () => { lineFilter = b.dataset.line; renderRoster(); }));
}

function renderDivFilter() {
  const base = roster.filter(p => isActive(p) && onLine(p));
  const divs = [...new Set(roster.filter(p => p.classification).map(p => p.classification))].sort((a, b) => a - b);
  if (!divs.length) { $("#div-filter").innerHTML = ""; return; }
  const chip = (val, label, n) => `<button class="chip ${String(divFilter) === String(val) ? "active" : ""}" data-div="${val}" aria-pressed="${String(divFilter) === String(val)}">${label}<span>${n}</span></button>`;
  $("#div-filter").innerHTML = `<span class="chips-label">Division</span>` + chip("", "All", base.length) +
    divs.map(d => chip(d, "D" + d, base.filter(p => p.classification === d).length)).join("");
  $("#div-filter").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    divFilter = b.dataset.div === "" ? "" : Number(b.dataset.div); renderRoster();
  }));
}

function renderPosFilter() {
  const base = roster.filter(p => isActive(p) && onLine(p) && onDiv(p));
  const n = k => base.filter(p => posNums(p.primary).includes(k) || (useAlt && posNums(p.secondary).includes(k))).length;
  const chip = k => `<button class="chip pos-chip ${posFilter.has(k) ? "active" : ""}" data-pos="${k}" aria-pressed="${posFilter.has(k)}"><i>${k}</i>${esc(posNames[k] || "Pos " + k)}<span>${n(k)}</span></button>`;
  $("#pos-filter").innerHTML = `<span class="chips-label">Position</span>` +
    `<button class="chip ${!posFilter.size ? "active" : ""}" data-pos="" aria-pressed="${!posFilter.size}">All</button>` +
    [1, 2, 3, 4, 5].map(chip).join("") +
    `<label class="alt-toggle"><input type="checkbox" ${useAlt ? "checked" : ""}> Include alt position</label>`;
  $("#pos-filter").querySelectorAll("button").forEach(b => b.addEventListener("click", () => {
    const k = Number(b.dataset.pos);
    if (!k) posFilter.clear(); else posFilter.has(k) ? posFilter.delete(k) : posFilter.add(k);
    renderRoster();
  }));
  $("#pos-filter input").addEventListener("change", e => { useAlt = e.target.checked; renderRoster(); });
}

const numKey = n => n === "" || n == null ? Infinity : Number(n) + (n.length > 1 && n.startsWith("0") ? -0.5 / n.length : 0);
const SORTS = {
  rank: (a, b) => (b.points ?? -1) - (a.points ?? -1),
  number: (a, b) => numKey(a.number) - numKey(b.number),
  name: (a, b) => a.name.localeCompare(b.name),
  div: (a, b) => (b.classification ?? -1) - (a.classification ?? -1) || SORTS.rank(a, b),
  primary: (a, b) => (posNums(a.primary)[0] ?? 9) - (posNums(b.primary)[0] ?? 9) || SORTS.rank(a, b),
  secondary: (a, b) => (posNums(a.secondary)[0] ?? 9) - (posNums(b.secondary)[0] ?? 9) || SORTS.rank(a, b),
  line: (a, b) => (a.line || "~").localeCompare(b.line || "~") || SORTS.rank(a, b),
};

function filteredRoster() {
  const list = roster.filter(p => isActive(p) && onLine(p) && onDiv(p) && posMatch(p));
  list.sort((a, b) => SORTS[rosterSort](a, b) * sortDir);
  return list;
}

function posCell(v, primary) {
  const nums = posNums(v);
  if (!v) return `<span class="muted">–</span>`;
  if (/any/i.test(v)) return `<span class="pos-pill any">Any</span>`;
  return nums.map(k => `<span class="pos-pill p${k} ${posFilter.has(k) ? "hit" : ""}" title="${esc(posNames[k] || "")}"><b>${k}</b>${esc(posNames[k] || "")}</span>`).join("");
}

function rosterTable(list) {
  const cols = [["number", "#"], ["name", "Player"], ["div", "Div"], ["rank", "Points"], ["primary", "Primary"], ["secondary", "Alt"], ["line", "Line"]];
  const th = ([k, label]) => `<th><button data-sort="${k}" class="${rosterSort === k ? "on" : ""}">${label}${rosterSort === k ? `<i>${sortDir > 0 ? "▾" : "▴"}</i>` : ""}</button></th>`;
  return `<div class="roster-table-wrap"><table class="roster-table"><thead><tr>${cols.map(th).join("")}</tr></thead><tbody>${list.map(p => {
    const l = lines.find(x => x.name.toLowerCase() === String(p.line || "").toLowerCase());
    return `<tr class="${posMatch(p) === 1 ? "alt-match" : ""}">
      <td class="t-num">${p.number ? esc(p.number) : "–"}</td>
      <td class="t-name">${esc(p.name)}${p.captain ? ` <span class="cap">C</span>` : ""}</td>
      <td>${divBadge(p.classification, "sm")}</td>
      <td class="t-pts">${p.points != null ? esc(p.points) : "–"}</td>
      <td>${posCell(p.primary, true)}</td>
      <td class="t-alt">${posCell(p.secondary)}</td>
      <td>${l ? `<span class="line-dot" style="--line:${esc(l.color)}">${esc(l.name)}</span>` : `<span class="muted">–</span>`}</td>
    </tr>`; }).join("")}</tbody></table></div>`;
}

function renderRoster(sort) {
  if (sort) { rosterSort = sort; sortDir = 1; }
  renderLines();
  renderDivFilter();
  renderPosFilter();
  const active = filteredRoster();
  const pending = roster.filter(p => !isActive(p));
  document.querySelectorAll("#roster-sort button").forEach(b => b.setAttribute("aria-selected", b.dataset.sort === rosterSort));
  document.querySelectorAll("#roster-view button").forEach(b => b.setAttribute("aria-selected", b.dataset.view === rosterView));
  $("#roster-count").textContent = `${active.length} players`;
  $("#roster-export").innerHTML = `⤓ Export${active.length !== roster.filter(isActive).length ? ` ${active.length} shown` : ""} (CSV)`;
  const empty = `<p class="empty">${lineFilter && !roster.some(p => (p.line || "").toLowerCase() === lineFilter.toLowerCase()) ? `The ${esc(lineFilter)} line roster hasn't been set yet.` : "No players match these filters."}</p>`;
  const grid = $("#roster-grid");
  grid.className = rosterView === "grid" ? "roster-grid-view" : "card-grid";
  grid.innerHTML = !active.length ? empty : rosterView === "grid" ? rosterTable(active) : active.map(playerCard).join("");
  grid.querySelectorAll("th button").forEach(b => b.addEventListener("click", () => {
    if (rosterSort === b.dataset.sort) sortDir *= -1; else { rosterSort = b.dataset.sort; sortDir = 1; }
    renderRoster();
  }));
  $("#roster-pending").innerHTML = pending.length
    ? `<h3 class="subhead">Pending / joining</h3><div class="card-grid">${pending.map(playerCard).join("")}</div>` : "";
}

function exportRoster() {
  const list = filteredRoster();
  const rows = [["Number", "Name", "Division", "Points", "Primary position", "Alt position", "Line", "Captain"]].concat(
    list.map(p => [p.number, p.name, p.classification ? "D" + p.classification : "", p.points ?? "", posLabel(p.primary), posLabel(p.secondary), p.line || "", p.captain ? "Yes" : ""]));
  const csv = rows.map(r => r.map(v => { v = String(v ?? ""); return /[",\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; }).join(",")).join("\r\n");
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" }));
  const tag = [lineFilter, divFilter !== "" && "D" + divFilter, posFilter.size && "pos-" + [...posFilter].sort().join("")].filter(Boolean).join("-");
  const d = new Date(), ymd = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, "0")).join("-");
  a.download = `azbz-roster${tag ? "-" + tag.toLowerCase() : ""}-${ymd}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Sunday practice plan ---------- */
let practice = null;
const toMin = t => { const [h, m] = t.split(":").map(Number); return h * 60 + m; };
const fmt12 = t => { const [h, m] = t.split(":").map(Number); return `${(h + 11) % 12 + 1}:${String(m).padStart(2, "0")}${h < 12 ? " AM" : " PM"}`; };
const fmtShort = t => fmt12(t).replace(":00", "").replace(" ", "").toLowerCase();

function renderPractice(pr, group = localStorage.getItem("azbz-practice-group") || "") {
  practice = pr;
  const ws = pr.windows || [], t0 = toMin(pr.doorsOpen), t1 = toMin(pr.ends), span = t1 - t0;
  const pct = t => ((toMin(t) - t0) / span * 100).toFixed(2) + "%";
  const w = (a, b) => ((toMin(b) - toMin(a)) / span * 100).toFixed(2) + "%";
  const ticks = [];
  for (let m = Math.ceil(t0 / 60) * 60; m <= t1; m += 60) ticks.push(`<span style="left:${((m - t0) / span * 100).toFixed(2)}%">${fmtShort(`${Math.floor(m / 60)}:00`)}</span>`);
  const tr = pr.transition;
  const mine = x => !group || x.group === group;
  const chip = (v, label) => `<button class="chip ${group === v ? "active" : ""}" data-group="${esc(v)}" aria-pressed="${group === v}">${esc(label)}</button>`;

  $("#practice-body").innerHTML = `
    <div class="pr-top">
      <p class="pr-meta"><span class="pr-badge">${esc(pr.badge)}</span><b>${esc(pr.day)}</b> · Doors open ${fmt12(pr.doorsOpen)} · Practice ends ${fmt12(pr.ends)}</p>
      <div class="chips" role="group" aria-label="Highlight my group"><span class="chips-label">My group</span>${chip("", "Both")}${ws.map(x => chip(x.group, x.group)).join("")}</div>
    </div>

    <div class="pr-timeline" role="img" aria-label="${esc(ws.map(x => `${x.group}: arrive ${fmt12(x.arrive)}, practice ${fmt12(x.start)} to ${fmt12(x.end)}`).join("; "))}">
      <div class="pr-track">
        <div class="pr-ticks">${ticks.join("")}</div>
        ${tr ? `<div class="pr-trans" style="left:${pct(tr.start)};width:${w(tr.start, tr.end)}"><span>Switch</span></div>` : ""}
        ${ws.map(x => `<div class="pr-lane ${mine(x) ? "" : "dim"}" style="--c:${esc(x.color)}">
          <span class="pr-lane-label">${esc(x.group)}</span>
          <div class="pr-arrive" style="left:${pct(x.arrive)};width:${w(x.arrive, x.start)}" title="Arrive ${fmt12(x.arrive)}"></div>
          <div class="pr-win" style="left:${pct(x.start)};width:${w(x.start, x.end)}"><b>${fmtShort(x.start)}–${fmtShort(x.end)}</b></div>
        </div>`).join("")}
      </div>
      <p class="pr-legend"><i class="lg-arrive"></i>Arrive & set up <i class="lg-win"></i>On-field window <i class="lg-trans"></i>Transition</p>
    </div>

    <div class="pr-windows">
      ${ws.map((x, i) => `<article class="pr-window ${mine(x) ? "" : "dim"} ${group && mine(x) ? "mine" : ""}" style="--c:${esc(x.color)}">
        <p class="pr-wlabel">Window ${i + 1}${group && mine(x) ? ` <span>Your window</span>` : ""}</p>
        <h3>${esc(x.group)}</h3>
        <dl><div><dt>Arrive</dt><dd>${fmt12(x.arrive)}</dd></div><div><dt>Start</dt><dd>${fmt12(x.start)}</dd></div><div><dt>End</dt><dd>${fmt12(x.end)}</dd></div></dl>
      </article>`).join("")}
      ${tr ? `<article class="pr-window pr-switch">
        <p class="pr-wlabel">${toMin(tr.end) - toMin(tr.start)}-minute transition</p>
        <h3>${fmt12(tr.start)} – ${fmt12(tr.end)}</h3>
        <ul>${tr.points.map(p => `<li>${esc(p)}</li>`).join("")}</ul>
      </article>` : ""}
    </div>

    <div class="pr-cols">
      <div>
        <h3 class="subhead">Logistics</h3>
        <ul class="pr-list">${(pr.logistics || []).map(l => `<li>${esc(l)}</li>`).join("")}</ul>
        ${pr.logisticsWhy ? `<p class="callout-note">${esc(pr.logisticsWhy)}</p>` : ""}
      </div>
      <div>
        <h3 class="subhead">Coaching & practice expectations</h3>
        <ol class="pr-expect">${(pr.expectations || []).map(e => `<li><b>${esc(e.title)}</b><span>${esc(e.text)}</span></li>`).join("")}</ol>
      </div>
    </div>

    <blockquote class="pr-final">
      ${(pr.finalThoughts || []).map(p => `<p>${esc(p)}</p>`).join("")}
      ${pr.motto ? `<p class="pr-motto">${esc(pr.motto)}</p>` : ""}
    </blockquote>`;

  $("#practice-body").querySelectorAll("[data-group]").forEach(b => b.addEventListener("click", () => {
    localStorage.setItem("azbz-practice-group", b.dataset.group); renderPractice(pr, b.dataset.group);
  }));
}

/* ---------- Sponsors ---------- */
function renderSponsors(list) {
  const logo = s => s.wordmark
    ? `<span class="wordmark"><img src="${esc(s.logo)}" alt="">${esc(s.name)}</span>`
    : `<img src="${esc(s.logo)}" alt="${esc(s.name)}">`;
  $("#sponsor-grid").innerHTML = list.map(s => `
    <a class="sponsor" href="${esc(s.url)}" target="_blank" rel="noopener sponsored">
      <div class="sponsor-logo">${logo(s)}</div>
      <div class="sponsor-body">
        <h3>${esc(s.name)}</h3>
        <p class="muted">${esc(s.blurb || "")}</p>
        <span class="sponsor-cta">${esc(s.cta || "Visit")} ↗${s.note ? `<small>${esc(s.note)}</small>` : ""}</span>
      </div>
    </a>`).join("");
  $("#footer-sponsors").innerHTML = list.length ? `<span>Sponsored by</span>` + list.map(s =>
    `<a href="${esc(s.url)}" target="_blank" rel="noopener sponsored" title="${esc(s.name)}">${logo(s)}</a>`).join("") : "";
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
document.querySelectorAll("#roster-sort button").forEach(btn => btn.addEventListener("click", () => renderRoster(btn.dataset.sort)));
document.querySelectorAll("#roster-view button").forEach(btn => btn.addEventListener("click", () => {
  rosterView = btn.dataset.view; localStorage.setItem("azbz-roster-view", rosterView); renderRoster();
}));
$("#roster-export").addEventListener("click", exportRoster);
document.querySelectorAll("#schedule .tabs button").forEach(btn => btn.addEventListener("click", () => {
  document.querySelectorAll("#schedule .tabs button").forEach(b => b.setAttribute("aria-selected", b === btn));
  renderEvents(btn.dataset.view);
}));
$(".menu-btn").addEventListener("click", e => {
  const open = $("#nav").classList.toggle("open");
  e.currentTarget.setAttribute("aria-expanded", open);
});
document.querySelectorAll("#nav a").forEach(a => a.addEventListener("click", () => $("#nav").classList.remove("open")));

/* ---------- Paint splats ---------- */
function splatPath(seed = Math.random) {
  // Organic blob: random radii with a few long "arms", smoothed with curves through midpoints.
  const n = 24, pts = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + seed() * 0.15;
    const arm = seed() < 0.22 ? 1.35 + seed() * 0.35 : 0.82 + seed() * 0.22;
    pts.push([Math.cos(a) * 50 * arm, Math.sin(a) * 50 * arm]);
  }
  const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
  let m = mid(pts[n - 1], pts[0]), d = `M${m[0].toFixed(1)} ${m[1].toFixed(1)}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = mid(p, pts[(i + 1) % n]);
    d += `Q${p[0].toFixed(1)} ${p[1].toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  }
  let drops = "";
  for (let i = 0; i < 7; i++) {
    const a = seed() * Math.PI * 2, r = 74 + seed() * 22, s = 2.5 + seed() * 6;
    drops += `<circle cx="${(Math.cos(a) * r).toFixed(1)}" cy="${(Math.sin(a) * r).toFixed(1)}" r="${s.toFixed(1)}"/>`;
  }
  return `<path d="${d}Z"/>${drops}`;
}
(() => {
  const big = document.getElementById("big-splat");
  if (big) big.innerHTML = `<g fill="currentColor">${splatPath()}</g>`;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const colors = ["#ff5a1f", "#b6f23a", "#3a9bff", "#ffd23a", "#ff4fa3"];
  document.addEventListener("pointerdown", e => {
    if (e.target.closest("canvas, input, textarea, select, .lb-tools, button")) return;
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "-100 -100 200 200"); s.classList.add("click-splat");
    s.style.left = e.clientX + "px"; s.style.top = e.clientY + "px";
    s.style.setProperty("--r", Math.round(Math.random() * 360) + "deg");
    s.innerHTML = `<g fill="${colors[Math.floor(Math.random() * colors.length)]}">${splatPath()}</g>`;
    document.body.appendChild(s);
    s.addEventListener("animationend", () => s.remove());
  });
})();

// Safety net: if the browser stalls CSS animations, never leave the hero invisible.
setTimeout(() => document.documentElement.classList.add("anim-done"), 2500);

/* ---------- Modern touches: active nav + scroll reveal ---------- */
(() => {
  const links = [...document.querySelectorAll("#nav a")];
  const sections = links.map(a => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  const setActive = () => {
    const y = window.scrollY + window.innerHeight * 0.35;
    let current = null;
    sections.forEach(s => { if (s.offsetTop <= y) current = s; });
    links.forEach(a => a.classList.toggle("active", !!current && a.getAttribute("href") === "#" + current.id));
  };
  window.addEventListener("scroll", setActive, { passive: true });
  setActive();

  if (!("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver(entries => entries.forEach(e => {
    if (e.isIntersecting) {
      e.target.querySelectorAll(".card, .event, .news, .callout, .line-card, .checklist li, details, .sponsor").forEach((c, i) => c.style.setProperty("--i", i));
      e.target.classList.add("in"); io.unobserve(e.target);
    }
  }), { rootMargin: "0px 0px -8% 0px" });
  document.querySelectorAll(".section, .hero-grid").forEach(el => { el.classList.add("reveal"); io.observe(el); });
})();

/* ---------- Collapsible sections ---------- */
const Sections = (() => {
  const KEY = "azbz-open";
  let openSet;
  try { openSet = new Set(JSON.parse(localStorage.getItem(KEY))); } catch {}
  if (!openSet || !localStorage.getItem(KEY)) openSet = new Set(["schedule"]);
  const persist = () => localStorage.setItem(KEY, JSON.stringify([...openSet]));
  const all = [...document.querySelectorAll("main > .section")];

  all.forEach(sec => {
    let head = sec.querySelector(":scope > .section-head");
    const h2 = head ? head.querySelector("h2") : sec.querySelector(":scope > h2");
    if (!head) { head = document.createElement("div"); head.className = "section-head"; sec.insertBefore(head, h2); head.appendChild(h2); }
    // Move everything after the header into an animated body wrapper.
    const body = document.createElement("div"); body.className = "section-body"; body.id = sec.id + "-panel";
    const inner = document.createElement("div"); inner.className = "section-inner";
    body.appendChild(inner);
    [...sec.children].filter(el => el !== head).forEach(el => inner.appendChild(el));
    sec.appendChild(body);
    // Turn the title into a toggle button with a summary line + chevron.
    const btn = document.createElement("button");
    btn.className = "sec-toggle"; btn.type = "button"; btn.setAttribute("aria-controls", body.id);
    btn.append(...h2.childNodes);
    btn.insertAdjacentHTML("beforeend", `<span class="section-sum"></span><span class="chev" aria-hidden="true"></span>`);
    h2.appendChild(btn);
    head.classList.add("sec-head");
    head.addEventListener("click", e => {
      if (e.target.closest("button, input, a, label, select") && !e.target.closest(".sec-toggle")) return;
      toggle(sec);
    });
    set(sec, openSet.has(sec.id), false);
  });

  function set(sec, open, animate = true) {
    const inner = sec.querySelector(".section-inner");
    if (animate) {
      sec.classList.add("animating");
      clearTimeout(sec._t); sec._t = setTimeout(() => sec.classList.remove("animating"), 420);
    }
    sec.classList.toggle("open", open);
    sec.querySelector(".sec-toggle").setAttribute("aria-expanded", open);
    inner.inert = !open;
    open ? openSet.add(sec.id) : openSet.delete(sec.id);
    persist();
    if (open) window.dispatchEvent(new Event("resize"));   // let the layout board size itself
  }
  const toggle = sec => set(sec, !sec.classList.contains("open"));
  const openById = id => { const s = document.getElementById(id); if (s && s.classList.contains("section") && !s.classList.contains("open")) set(s, true); };

  // Nav links, quick tiles, and any in-page link open their section first.
  document.addEventListener("click", e => {
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    const id = a.getAttribute("href").slice(1); if (!id) return;
    const target = document.getElementById(id); if (!target) return;
    const sec = target.closest(".section"); if (sec) openById(sec.id);
  });
  // Deep links (#layouts, ?room=...) open on arrival.
  const fromUrl = new URLSearchParams(location.search).get("room") ? "layouts" : location.hash.slice(1);
  if (fromUrl) { const t = document.getElementById(fromUrl); const sec = t && t.closest(".section"); if (sec) { set(sec, true, false); requestAnimationFrame(() => sec.scrollIntoView()); } }

  const setAll = open => all.forEach(s => set(s, open));
  return { openById, setAll, summarize: (id, text) => { const el = document.querySelector(`#${id} .section-sum`); if (el) el.textContent = text; } };
})();

document.querySelectorAll(".expand-all [data-all]").forEach(b => b.addEventListener("click", () => Sections.setAll(b.dataset.all === "open")));

function updateSummaries() {
  const S = Sections.summarize, t = today();
  const next = allEvents.filter(e => parseDate(e.endDate || e.date) >= t).sort((a, b) => parseDate(a.date) - parseDate(b.date));
  S("schedule", next.length ? `Next: ${next[0].title} · ${fmtLong(parseDate(next[0].date))} · ${next.length} upcoming` : "Nothing scheduled yet");
  const newsEls = document.querySelectorAll("#news-list .news h3");
  if (practice) S("practice", `${practice.badge} · ` + practice.windows.map(x => `${x.group} ${fmtShort(x.start)}–${fmtShort(x.end)}`).join(" · "));
  S("news", newsEls.length ? `Latest: ${newsEls[0].textContent}` : "No news yet");
  const active = roster.filter(p => p.status !== "pending").length;
  S("roster", `${active} players · ${lines.length} lines${roster.length - active ? ` · ${roster.length - active} pending` : ""}`);
  S("coaches", `${document.querySelectorAll("#coach-grid .card").length} coaches`);
  S("playbook", `${document.querySelectorAll(".callout").length} callouts · drill library`);
  S("layouts", "Draw plays on field layouts · live rooms");
  const gear = document.querySelectorAll("#gear-list input"), packed = [...gear].filter(i => i.checked).length;
  S("gear", `${packed} of ${gear.length} packed`);
  S("links", [...document.querySelectorAll("#link-grid h3")].map(h => h.textContent).join(" · "));
  S("sponsors", [...document.querySelectorAll(".sponsor h3")].map(h => h.textContent).join(" · "));
  S("contact", "About us · home field · get in touch");
}
document.addEventListener("change", e => { if (e.target.closest("#gear-list")) updateSummaries(); });

/* ---------- Boot ---------- */
(async () => {
  const run = async (name, fn) => { try { fn(await load(name)); } catch (err) { console.error(err); } };
  await Promise.all([
    run("team", t => { posNames = t.positionNames || {}; lines = t.lines || []; renderTeam(t); }),
    run("events", ev => { allEvents = ev; renderEvents(); renderNextEvent(); }),
    run("announcements", renderNews),
    run("roster", r => { roster = r; renderRoster(); }),
    run("resources", renderResources),
    run("sponsors", renderSponsors),
    run("practice", renderPractice)
  ]);
  if (roster.length) renderRoster(); // re-render once position names are loaded
  updateSummaries();
})();
