// Layout board: pick or upload a field layout, then draw plays on it.
// Drawings are vector strokes (0–1 coordinates).
//  - Solo mode: saved per layout on this device (localStorage).
//  - Live room: shared through Firebase Realtime Database (see README → "Live rooms").
(() => {
  const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = s => document.querySelector(s);
  const board = $("#lb-canvas"), ctx = board.getContext("2d");
  const KEY = id => `azbz-layout-${id}`;
  let bg = null, aspect = 1.6, layoutId = "blank", layoutTitle = "Blank field", layoutUrl = "", layoutSrc = "";
  let strokes = [], redo = [], current = null;
  let tool = "pen", color = "#ff5a1f", size = 4;

  // Live room state
  let room = null, live = {};
  const clientId = sessionStorage.getItem("azbz-client") || (() => { const id = Math.random().toString(36).slice(2, 10); sessionStorage.setItem("azbz-client", id); return id; })();
  const CODE_CHARS = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

  /* ---------- drawing ---------- */
  function drawField(c, W, H) {
    c.fillStyle = "#2c5e37"; c.fillRect(0, 0, W, H);
    c.strokeStyle = "rgba(255,255,255,.75)"; c.lineWidth = Math.max(1.5, W / 500);
    const m = W * 0.03;
    c.strokeRect(m, m, W - 2 * m, H - 2 * m);
    c.beginPath(); c.moveTo(W / 2, m); c.lineTo(W / 2, H - m); c.stroke();          // center line
    c.setLineDash([W / 80, W / 80]);
    [0.25, 0.75].forEach(f => { c.beginPath(); c.moveTo(W * f, m); c.lineTo(W * f, H - m); c.stroke(); }); // 50s-ish
    c.setLineDash([]);
    const bw = W * 0.04, bh = H * 0.16;                                              // start stations
    c.strokeRect(m, H / 2 - bh / 2, bw, bh); c.strokeRect(W - m - bw, H / 2 - bh / 2, bw, bh);
    c.fillStyle = "rgba(255,255,255,.55)"; c.font = `700 ${Math.round(W / 45)}px Inter, sans-serif`; c.textAlign = "center";
    c.fillText("SNAKE SIDE", W / 2, m + W / 30); c.fillText("DORITO SIDE", W / 2, H - m - W / 60);
  }

  function drawStroke(c, s, W, H) {
    if (!s || !s.pts || !s.pts.length) return;
    const lw = s.size * W / 800, P = s.pts.map(p => [p[0] * W, p[1] * H]);
    c.strokeStyle = c.fillStyle = s.color; c.lineWidth = lw; c.lineCap = c.lineJoin = "round";
    if (s.tool === "pen") {
      c.beginPath(); P.forEach(([x, y], i) => i ? c.lineTo(x, y) : c.moveTo(x, y));
      if (P.length === 1) c.lineTo(P[0][0] + .1, P[0][1]);
      c.stroke();
    } else if (s.tool === "arrow" && P.length > 1) {
      const [[x0, y0], [x1, y1]] = [P[0], P[P.length - 1]], a = Math.atan2(y1 - y0, x1 - x0), h = lw * 4;
      c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke();
      c.beginPath(); c.moveTo(x1, y1);
      c.lineTo(x1 - h * Math.cos(a - .45), y1 - h * Math.sin(a - .45));
      c.lineTo(x1 - h * Math.cos(a + .45), y1 - h * Math.sin(a + .45)); c.closePath(); c.fill();
    } else if (s.tool === "dot") {
      const [x, y] = P[0], r = lw * 4.5;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill();
      c.lineWidth = Math.max(1, lw / 2.5); c.strokeStyle = "#fff"; c.stroke();
      if (s.label) { c.fillStyle = "#111"; c.font = `800 ${r * 1.15}px Inter, sans-serif`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(s.label, x, y + r * .05); c.textBaseline = "alphabetic"; }
    }
  }

  function paint(c, W, H) {
    c.clearRect(0, 0, W, H);
    bg ? c.drawImage(bg, 0, 0, W, H) : drawField(c, W, H);
    strokes.forEach(s => drawStroke(c, s, W, H));
    Object.values(live).forEach(s => drawStroke(c, s, W, H));   // other people mid-stroke
    if (current) drawStroke(c, current, W, H);
  }
  const repaint = () => paint(ctx, W, H);

  let W = 0, H = 0;
  function resize() {
    const dpr = window.devicePixelRatio || 1;
    W = board.parentElement.clientWidth;
    H = W / aspect;
    const maxH = document.fullscreenElement ? window.innerHeight - 70 : window.innerHeight * 0.85;
    if (H > maxH) { H = maxH; W = H * aspect; }
    board.style.width = W + "px"; board.style.height = H + "px";
    board.width = Math.round(W * dpr); board.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    repaint();
  }

  /* ---------- input ---------- */
  const r4 = n => Math.round(n * 10000) / 10000;
  const clean = s => { const o = { tool: s.tool, color: s.color, size: s.size, pts: s.pts.map(p => [r4(p[0]), r4(p[1])]) }; if (s.label) o.label = s.label; return o; };
  const pt = e => { const r = board.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  let lastSend = 0;
  board.addEventListener("pointerdown", e => {
    board.setPointerCapture(e.pointerId);
    current = { tool, color, size, pts: [pt(e)] };
    if (tool === "dot") current.label = $("#lb-label").value.trim().slice(0, 2);
    repaint();
  });
  board.addEventListener("pointermove", e => {
    if (!current || current.tool === "dot") return;
    if (current.tool === "pen") current.pts.push(pt(e)); else current.pts[1] = pt(e);
    repaint();
    if (room && Date.now() - lastSend > 60) { lastSend = Date.now(); room.api.set(room.liveRef, clean(current)).catch(() => {}); }
  });
  const finish = () => {
    if (!current) return;
    const valid = current.tool !== "arrow" || current.pts.length > 1;
    if (valid && room) {
      const s = clean(current), r = room.api.push(room.strokesRef);
      room.myKeys.push(r.key);
      strokes.push({ ...s, _k: r.key });
      room.api.set(r, s).catch(err => roomError(err));
      room.api.remove(room.liveRef).catch(() => {});
      updateButtons();
    } else if (valid) { strokes.push(current); redo = []; save(); }
    current = null; repaint();
  };
  board.addEventListener("pointerup", finish);
  board.addEventListener("pointercancel", finish);

  /* ---------- persistence (solo) ---------- */
  const save = () => { if (!room) { try { localStorage.setItem(KEY(layoutId), JSON.stringify(strokes)); } catch {} } updateButtons(); };
  const loadStrokes = () => { try { strokes = JSON.parse(localStorage.getItem(KEY(layoutId)) || "[]"); } catch { strokes = []; } redo = []; updateButtons(); };
  const updateButtons = () => {
    $("#lb-undo").disabled = room ? !room.myKeys.length : !strokes.length;
    $("#lb-redo").disabled = room ? true : !redo.length;
  };

  function showLayout(title, img, url, src) {
    layoutTitle = title; bg = img || null; layoutUrl = url || ""; layoutSrc = src || "";
    $("#lb-link").hidden = !layoutUrl; if (layoutUrl) $("#lb-link").href = layoutUrl;
    aspect = img ? img.naturalWidth / img.naturalHeight : 1.6;
    $("#lb-title").textContent = title;
  }
  async function useLayout(id, title, img, url = "", src = "") {
    if (room) {   // in a room, switching layouts switches it for everyone
      if (!confirm("Switch the layout for everyone in this room? This also clears the drawings.")) return;
      layoutSrc = src; layoutTitle = title; layoutUrl = url;
      await room.api.set(room.api.child(room.base, "meta"), await metaForCurrent()).catch(roomError);
      await room.api.set(room.strokesRef, null).catch(roomError);
      return;
    }
    layoutId = id;
    showLayout(title, img, url, src);
    document.querySelectorAll("#lb-gallery button[data-id]").forEach(b => b.classList.toggle("active", b.dataset.id === id));
    loadStrokes(); resize();
  }
  const loadImg = src => new Promise((ok, fail) => { const i = new Image(); i.onload = () => ok(i); i.onerror = fail; i.src = src; });

  /* ---------- gallery ---------- */
  async function buildGallery() {
    let list = [];
    try { list = await (await fetch("data/layouts.json", { cache: "no-cache" })).json(); } catch {}
    const saved = localStorage.getItem("azbz-layout-upload-img");
    const items = [
      ...list.map((l, i) => ({ id: "team-" + (l.id || i), title: l.title, src: l.image, sub: l.event || "", url: l.gunzup || "" })),
      ...(saved ? [{ id: "upload", title: "My upload", src: saved, sub: "This device" }] : []),
      { id: "blank", title: "Blank field", sub: "Generic" }
    ];
    $("#lb-gallery").innerHTML = items.map(l => `
      <button data-id="${l.id}" ${l.src ? `data-src="${l.src.startsWith("data:") ? "upload" : esc(l.src)}"` : ""} data-title="${esc(l.title)}" data-url="${esc(l.url || "")}">
        <span class="thumb" ${l.src ? `style="background-image:url('${l.src.startsWith("data:") ? l.src : esc(l.src)}')"` : ""}></span>
        <b>${esc(l.title)}</b><small>${esc(l.sub)}</small>
      </button>`).join("") + `
      <label class="upload-tile"><input type="file" id="lb-file" accept="image/*" hidden><span class="thumb">+</span><b>Upload layout</b><small>Photo or image</small></label>`;
    $("#lb-gallery").querySelectorAll("button[data-id]").forEach(b => b.addEventListener("click", async () => {
      const src = b.dataset.src === "upload" ? localStorage.getItem("azbz-layout-upload-img") : (b.dataset.src || "");
      useLayout(b.dataset.id, b.dataset.title, src ? await loadImg(src) : null, b.dataset.url, src);
    }));
    $("#lb-file").addEventListener("change", onUpload);
    if (room) return;
    const first = items[0];
    useLayout(first.id, first.title, first.src ? await loadImg(first.src).catch(() => null) : null, first.url, first.src || "");
  }

  async function shrink(src, max, q) {
    const raw = await loadImg(src);
    const scale = Math.min(1, max / Math.max(raw.naturalWidth, raw.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(raw.naturalWidth * scale); c.height = Math.round(raw.naturalHeight * scale);
    c.getContext("2d").drawImage(raw, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", q);
  }

  async function onUpload(e) {
    const f = e.target.files[0]; if (!f) return;
    const data = await shrink(URL.createObjectURL(f), 1600, 0.85);
    try { localStorage.setItem("azbz-layout-upload-img", data); localStorage.removeItem(KEY("upload")); } catch { alert("That image is too big to save on this device, but you can still draw on it now."); }
    await buildGallery();
    useLayout("upload", "My upload", await loadImg(data), "", data);
  }

  /* ---------- toolbar ---------- */
  document.querySelectorAll("#lb-tools [data-tool]").forEach(b => b.addEventListener("click", () => {
    tool = b.dataset.tool;
    document.querySelectorAll("#lb-tools [data-tool]").forEach(x => x.classList.toggle("active", x === b));
    $("#lb-label-wrap").hidden = tool !== "dot";
  }));
  document.querySelectorAll("#lb-colors [data-color]").forEach(b => {
    b.style.background = b.dataset.color;
    b.addEventListener("click", () => { color = b.dataset.color; document.querySelectorAll("#lb-colors [data-color]").forEach(x => x.classList.toggle("active", x === b)); });
  });
  $("#lb-size").addEventListener("input", e => size = Number(e.target.value));
  $("#lb-undo").addEventListener("click", () => {
    if (room) { const k = room.myKeys.pop(); if (k) room.api.remove(room.api.child(room.strokesRef, k)).catch(roomError); updateButtons(); return; }
    if (strokes.length) { redo.push(strokes.pop()); save(); repaint(); }
  });
  $("#lb-redo").addEventListener("click", () => { if (!room && redo.length) { strokes.push(redo.pop()); save(); repaint(); } });
  $("#lb-clear").addEventListener("click", () => {
    if (!strokes.length) return;
    if (room) { if (confirm("Clear all drawings for everyone in this room?")) { room.api.set(room.strokesRef, null).catch(roomError); room.myKeys = []; updateButtons(); } return; }
    if (confirm("Clear all drawings on this layout?")) { strokes = []; redo = []; save(); repaint(); }
  });

  function exportBlob() {
    const w = bg ? Math.min(bg.naturalWidth, 2000) : 1600, h = Math.round(w / aspect);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    return new Promise(r => c.toBlob(r, "image/png"));
  }
  const slug = () => layoutTitle.replace(/\W+/g, "-").replace(/^-|-$/g, "").toLowerCase() || "play";
  const download = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
  };
  const today = () => new Date().toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

  /* ---------- export menu ---------- */
  const menu = $("#lb-export-menu"), menuBtn = $("#lb-export-btn");
  const setMenu = open => { menu.hidden = !open; menuBtn.setAttribute("aria-expanded", open); };
  menuBtn.addEventListener("click", e => { e.stopPropagation(); setMenu(menu.hidden); });
  document.addEventListener("click", e => { if (!menu.hidden && !e.target.closest(".lb-export")) setMenu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && !menu.hidden) { setMenu(false); menuBtn.focus(); } });
  const canShareFiles = !!(navigator.canShare && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] }));
  menu.querySelector('[data-exp="share"]').hidden = !canShareFiles;

  menu.addEventListener("click", async e => {
    const b = e.target.closest("[data-exp]"); if (!b) return;
    setMenu(false);
    const kind = b.dataset.exp;
    if (kind === "png") download(await exportBlob(), `${slug()}-play.png`);
    else if (kind === "share") {
      const file = new File([await exportBlob()], `${slug()}-play.png`, { type: "image/png" });
      try { await navigator.share({ files: [file], title: layoutTitle }); } catch {}
    }
    else if (kind === "file") exportPlayFile();
    else if (kind === "sheet") openPlaySheet();
    else if (kind === "open") $("#lb-import").click();
  });

  function exportPlayFile() {
    const data = {
      app: "azbz-play", v: 1, saved: new Date().toISOString(),
      layout: { title: layoutTitle, link: layoutUrl || "", src: layoutSrc || "" },
      strokes: strokes.map(clean)
    };
    download(new Blob([JSON.stringify(data)], { type: "application/json" }), `${slug()}-play.json`);
  }

  function openPlaySheet() {
    const win = window.open("", "_blank");          // open now (inside the click) so pop-up blockers allow it
    if (!win) { alert("Your browser blocked the play sheet. Allow pop-ups for this site and try again."); return; }
    const w = bg ? Math.min(bg.naturalWidth, 2000) : 1600, h = Math.round(w / aspect);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    const img = c.toDataURL("image/png");
    const team = (document.querySelector("#brand-name")?.textContent || "AZ Battlezone").trim();
    const logo = new URL("img/brand/bz-logo.png", location.href).href;
    const portrait = aspect < 1;
    win.document.write(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(layoutTitle)} · Play sheet</title>
<style>
  @page { size: ${portrait ? "portrait" : "landscape"}; margin: 12mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font: 14px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; color: #111; background: #e9eaec; }
  .bar { position: sticky; top: 0; display: flex; gap: .6rem; align-items: center; justify-content: center; flex-wrap: wrap; padding: .7rem; background: #111; color: #fff; font-size: .9rem; }
  .bar button { font: 700 .95rem system-ui, sans-serif; padding: .55rem 1.1rem; border-radius: 999px; border: 0; background: #ff5a1f; color: #111; cursor: pointer; }
  .bar span { opacity: .7; }
  .sheet { background: #fff; max-width: 1100px; margin: 1.2rem auto; padding: 1.4rem 1.6rem; border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.12); }
  header { display: flex; align-items: center; gap: 1rem; border-bottom: 3px solid #ff5a1f; padding-bottom: .8rem; margin-bottom: 1rem; }
  header img { height: 54px; }
  header .t { flex: 1; }
  header small { display: block; text-transform: uppercase; letter-spacing: .14em; font-weight: 700; font-size: .7rem; color: #ff5a1f; }
  h1 { margin: .1rem 0 0; font-size: 1.7rem; line-height: 1.15; outline: none; }
  h1:empty::before { content: "Play name"; color: #aaa; }
  .meta { text-align: right; font-size: .8rem; color: #555; }
  .field { width: 100%; border-radius: 6px; display: block; border: 1px solid #ccc; }
  .cols { display: grid; grid-template-columns: 1.4fr 1fr; gap: 1.2rem; margin-top: 1rem; }
  h2 { font-size: .72rem; text-transform: uppercase; letter-spacing: .14em; color: #666; margin: 0 0 .4rem; }
  .notes { min-height: 7.5rem; border: 1px solid #ccc; border-radius: 6px; padding: .5rem .7rem; outline: none; white-space: pre-wrap;
    background: repeating-linear-gradient(transparent 0 1.45rem, #e6e6e6 1.45rem calc(1.45rem + 1px)); line-height: 1.45rem; }
  .notes:empty::before { content: "Tap to add notes: who goes where, the call, timing…"; color: #aaa; }
  table { width: 100%; border-collapse: collapse; font-size: .85rem; }
  td { border-bottom: 1px solid #e3e3e3; padding: .3rem .2rem; }
  td:first-child { width: 2rem; font-weight: 800; color: #ff5a1f; }
  td:last-child { width: 45%; border-bottom: 1px solid #bbb; }
  footer { margin-top: 1rem; font-size: .72rem; color: #888; display: flex; justify-content: space-between; }
  @media print { body { background: #fff; } .bar { display: none; } .field { width: auto; max-width: 100%; max-height: ${portrait ? "150mm" : "112mm"}; margin: 0 auto; } .cols, header { break-inside: avoid; } .sheet { box-shadow: none; margin: 0; max-width: none; padding: 0; border-radius: 0; } [contenteditable] { border-color: #bbb; } }
  @media (max-width: 640px) { .cols { grid-template-columns: 1fr; } .sheet { margin: 0; border-radius: 0; padding: 1rem; } }
</style></head><body>
<div class="bar"><span>Tap the play name and notes to edit, then</span><button onclick="print()">Print / Save as PDF</button></div>
<main class="sheet">
  <header><img src="${esc(logo)}" alt=""><div class="t"><small>${esc(team)} · Play sheet</small><h1 contenteditable="true" spellcheck="false"></h1></div>
    <div class="meta"><b>${esc(layoutTitle)}</b><br>${esc(today())}</div></header>
  <img class="field" src="${img}" alt="Play drawn on ${esc(layoutTitle)}">
  <div class="cols">
    <div><h2>Notes</h2><div class="notes" contenteditable="true"></div></div>
    <div><h2>Assignments</h2><table>${["Snake Attacker", "Snake Support", "Home", "Dorito Support", "Dorito Attacker"].map((p, i) => `<tr><td>${i + 1}</td><td>${p}</td><td contenteditable="true"></td></tr>`).join("")}</table></div>
  </div>
  <footer><span>${esc(team)} team hub</span><span>${layoutUrl ? esc(layoutUrl) : ""}</span></footer>
</main>
<script>document.querySelector("h1").focus();<\/script>
</body></html>`);
    win.document.close();
  }

  /* ---------- open a play file ---------- */
  $("#lb-import").addEventListener("change", async e => {
    const f = e.target.files[0]; e.target.value = ""; if (!f) return;
    let d; try { d = JSON.parse(await f.text()); } catch { d = null; }
    if (!d || d.app !== "azbz-play" || !Array.isArray(d.strokes)) { alert("That file isn't an AZ Battlezone play file."); return; }
    const okStroke = s => s && ["pen", "arrow", "dot"].includes(s.tool) && typeof s.color === "string" && /^#[0-9a-f]{3,8}$/i.test(s.color)
      && typeof s.size === "number" && Array.isArray(s.pts) && s.pts.length && s.pts.every(p => Array.isArray(p) && p.length === 2 && p.every(Number.isFinite));
    const list = d.strokes.filter(okStroke).map(s => clean({ ...s, label: typeof s.label === "string" ? s.label.slice(0, 2) : "" }));
    const L = d.layout || {}, raw = typeof L.src === "string" ? L.src : "";
    const src = /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw) || /^img\/[\w\-./]+$/.test(raw) ? raw : "";   // only images, never outside links
    const title = String(L.title || "Imported play").slice(0, 80);
    const link = /^https:\/\//.test(L.link || "") ? String(L.link) : "";
    const img = src ? await loadImg(src).catch(() => null) : null;

    if (room) {
      if (!confirm(`Load "${title}" for everyone in room ${room.code}? This replaces the drawings on the board.`)) return;
      layoutSrc = img ? src : ""; layoutTitle = title; layoutUrl = link;
      try {
        await room.api.set(room.api.child(room.base, "meta"), await metaForCurrent());
        await room.api.set(room.strokesRef, null);
        room.myKeys = [];
        for (const s of list) { const r = room.api.push(room.strokesRef); room.myKeys.push(r.key); await room.api.set(r, s); }
        updateButtons();
      } catch (err) { roomError(err); }
      return;
    }
    if (strokes.length && !confirm(`Open "${title}"? This replaces the drawing on that layout on this device.`)) return;
    let id;
    const match = [...document.querySelectorAll("#lb-gallery button[data-id]")].find(b => b.dataset.src !== "upload" && (b.dataset.src || "") === (img ? src : ""));
    if (match) id = match.dataset.id;
    else {   // a layout this site doesn't have (someone's upload): keep it as "My upload" on this device
      try { localStorage.setItem("azbz-layout-upload-img", src); } catch {}
      await buildGallery(); id = "upload";
    }
    layoutId = id;
    showLayout(title, img, link, img ? src : "");
    document.querySelectorAll("#lb-gallery button[data-id]").forEach(b => b.classList.toggle("active", b.dataset.id === id));
    strokes = list; redo = []; save(); resize();
  });

  $("#lb-full").addEventListener("click", () => {
    const wrap = $("#layout-board");
    document.fullscreenElement ? document.exitFullscreen() : wrap.requestFullscreen?.();
  });
  document.addEventListener("fullscreenchange", resize);
  window.addEventListener("resize", resize);

  /* =====================================================================
     Live rooms (Firebase Realtime Database)
     ===================================================================== */
  const FB = "https://www.gstatic.com/firebasejs/10.12.2/";
  let apiPromise = null;
  function getApi() {
    const cfg = window.AZBZ_FIREBASE;
    if (!cfg || !cfg.databaseURL) return Promise.resolve(null);
    apiPromise ||= Promise.all([import(FB + "firebase-app.js"), import(FB + "firebase-database.js")]).then(([app, db]) => {
      const fbApp = app.initializeApp(cfg);
      return { db: db.getDatabase(fbApp), ...db };
    });
    return apiPromise;
  }

  const myName = () => ($("#room-name").value.trim() || "Player").slice(0, 20);
  const myColor = ["#ff5a1f", "#b6f23a", "#3a9bff", "#ffd23a", "#ff4fa3"][parseInt(clientId, 36) % 5];
  function roomError(err) { console.error(err); setRoomMsg("Couldn't reach the room. Check your connection and try again."); }
  function setRoomMsg(t) { $("#room-msg").textContent = t || ""; }

  async function metaForCurrent() {
    let kind = "blank", src = "";
    if (layoutSrc.startsWith("data:")) { kind = "data"; src = await shrink(layoutSrc, 1200, 0.72); }
    else if (layoutSrc) { kind = "url"; src = layoutSrc; }
    return { kind, src, title: layoutTitle, link: layoutUrl || "", by: myName(), at: Date.now() };
  }

  async function applyMeta(meta) {
    const img = meta.kind !== "blank" && meta.src ? await loadImg(meta.src).catch(() => null) : null;
    showLayout(meta.title || "Shared layout", img, meta.link, meta.kind === "url" ? meta.src : (meta.kind === "data" ? meta.src : ""));
    document.querySelectorAll("#lb-gallery button[data-id]").forEach(b => b.classList.remove("active"));
    resize();
  }

  function renderRoomUI(people = {}) {
    const inRoom = !!room;
    $("#room-lobby").hidden = inRoom;
    $("#room-active").hidden = !inRoom;
    $("#layout-board").classList.toggle("is-live", inRoom);
    const list = Object.values(people);
    $("#room-open").innerHTML = inRoom
      ? `<span class="live-dot"></span>Live · ${esc(room.code)} · ${list.length}`
      : "👥 Live room";
    if (inRoom) {
      $("#room-code-show").textContent = room.code;
      $("#room-people").innerHTML = list.map(p => `<span class="person" style="--c:${esc(p.color || "#999")}">${esc(p.name || "Player")}</span>`).join("");
    }
    updateButtons();
  }

  async function joinRoom(code, create) {
    setRoomMsg("");
    const api = await getApi().catch(err => { console.error(err); return null; });
    if (!api) { $("#room-setup").hidden = false; $("#room-lobby").hidden = true; return; }
    code = code.toUpperCase().replace(/[^A-Z0-9]/g, "");
    if (!/^[A-Z2-9]{6}$/.test(code)) { setRoomMsg("Room codes are 6 letters/numbers."); return; }
    localStorage.setItem("azbz-name", myName());
    const base = api.ref(api.db, `rooms/${code}`);
    try {
      if (create) await api.set(api.child(base, "meta"), await metaForCurrent());
      else if (!(await api.get(api.child(base, "meta"))).exists()) { setRoomMsg(`No room called ${code}. Check the code.`); return; }
    } catch (err) { roomError(err); return; }

    if (room) leaveRoom(true);
    room = { code, api, base, strokesRef: api.child(base, "strokes"), liveRef: api.child(base, `live/${clientId}`), meRef: api.child(base, `people/${clientId}`), myKeys: [], unsubs: [] };
    strokes = []; redo = []; live = {};
    const { onChildAdded, onChildRemoved, onValue, child } = api;
    room.unsubs.push(
      onValue(child(base, "meta"), snap => { if (snap.exists()) applyMeta(snap.val()); }),
      onChildAdded(room.strokesRef, snap => {
        if (strokes.some(s => s._k === snap.key)) return;
        strokes.push({ ...snap.val(), _k: snap.key }); repaint();
      }),
      onChildRemoved(room.strokesRef, snap => {
        strokes = strokes.filter(s => s._k !== snap.key);
        room && (room.myKeys = room.myKeys.filter(k => k !== snap.key));
        repaint(); updateButtons();
      }),
      onValue(child(base, "live"), snap => { live = snap.val() || {}; delete live[clientId]; repaint(); }),
      onValue(child(base, "people"), snap => renderRoomUI(snap.val() || {}))
    );
    api.set(room.meRef, { name: myName(), color: myColor, at: Date.now() });
    api.onDisconnect(room.meRef).remove();
    api.onDisconnect(room.liveRef).remove();
    const u = new URL(location.href); u.searchParams.set("room", code); u.hash = "layouts";
    history.replaceState(null, "", u);
    renderRoomUI({ [clientId]: { name: myName(), color: myColor } });
  }

  function leaveRoom(silent) {
    if (!room) return;
    room.unsubs.forEach(u => u());
    room.api.remove(room.meRef).catch(() => {});
    room.api.remove(room.liveRef).catch(() => {});
    room = null; live = {};
    const u = new URL(location.href); u.searchParams.delete("room");
    history.replaceState(null, "", u);
    renderRoomUI();
    if (!silent) buildGallery();
  }

  const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), b => CODE_CHARS[b % CODE_CHARS.length]).join("");

  $("#room-name").value = localStorage.getItem("azbz-name") || "";
  $("#room-open").addEventListener("click", () => { const p = $("#room-panel"); p.hidden = !p.hidden; if (!p.hidden && !room) $("#room-name").focus(); });
  $("#room-create").addEventListener("click", () => joinRoom(newCode(), true));
  $("#room-join").addEventListener("click", () => joinRoom($("#room-code").value, false));
  $("#room-code").addEventListener("keydown", e => { if (e.key === "Enter") joinRoom($("#room-code").value, false); });
  $("#room-leave").addEventListener("click", () => leaveRoom(false));
  $("#room-copy").addEventListener("click", async () => {
    const u = new URL(location.href); u.hash = "layouts";
    const text = u.toString();
    try {
      if (navigator.share && /Mobi|Android/i.test(navigator.userAgent)) await navigator.share({ title: `Join room ${room.code}`, url: text });
      else { await navigator.clipboard.writeText(text); setRoomMsg("Invite link copied. Paste it in the team chat."); }
    } catch {}
  });
  window.addEventListener("pagehide", () => { if (room) { room.api.remove(room.meRef).catch(() => {}); room.api.remove(room.liveRef).catch(() => {}); } });

  buildGallery().then(() => {
    const code = new URLSearchParams(location.search).get("room");
    if (code) { $("#room-panel").hidden = false; joinRoom(code, false); }
  });
})();
