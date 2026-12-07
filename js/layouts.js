// Layout board: pick or upload a field layout, then draw plays on it.
// Drawings are stored as vector strokes (0–1 coordinates), saved per layout on this device.
(() => {
  const esc = (s = "") => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const $ = s => document.querySelector(s);
  const board = $("#lb-canvas"), ctx = board.getContext("2d");
  const KEY = id => `azbz-layout-${id}`;
  let bg = null, aspect = 1.6, layoutId = "blank", layoutTitle = "Blank field", layoutUrl = "";
  let strokes = [], redo = [], current = null;
  let tool = "pen", color = "#ff5a1f", size = 4;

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
    if (current) drawStroke(c, current, W, H);
  }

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
    paint(ctx, W, H);
  }

  /* ---------- input ---------- */
  const pt = e => { const r = board.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
  board.addEventListener("pointerdown", e => {
    board.setPointerCapture(e.pointerId);
    current = { tool, color, size, pts: [pt(e)] };
    if (tool === "dot") current.label = $("#lb-label").value.trim().slice(0, 2);
    paint(ctx, W, H);
  });
  board.addEventListener("pointermove", e => {
    if (!current || current.tool === "dot") return;
    if (current.tool === "pen") current.pts.push(pt(e)); else current.pts[1] = pt(e);
    paint(ctx, W, H);
  });
  const finish = () => {
    if (!current) return;
    if (current.tool !== "arrow" || current.pts.length > 1) { strokes.push(current); redo = []; save(); }
    current = null; paint(ctx, W, H);
  };
  board.addEventListener("pointerup", finish);
  board.addEventListener("pointercancel", finish);

  /* ---------- persistence ---------- */
  const save = () => { try { localStorage.setItem(KEY(layoutId), JSON.stringify(strokes)); } catch {} updateButtons(); };
  const loadStrokes = () => { try { strokes = JSON.parse(localStorage.getItem(KEY(layoutId)) || "[]"); } catch { strokes = []; } redo = []; updateButtons(); };
  const updateButtons = () => { $("#lb-undo").disabled = !strokes.length; $("#lb-redo").disabled = !redo.length; };

  function useLayout(id, title, img, url = "") {
    layoutId = id; layoutTitle = title; bg = img || null; layoutUrl = url;
    $("#lb-link").hidden = !url; if (url) $("#lb-link").href = url;
    aspect = img ? img.naturalWidth / img.naturalHeight : 1.6;
    $("#lb-title").textContent = title;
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
      const src = b.dataset.src === "upload" ? localStorage.getItem("azbz-layout-upload-img") : b.dataset.src;
      useLayout(b.dataset.id, b.dataset.title, src ? await loadImg(src) : null, b.dataset.url);
    }));
    $("#lb-file").addEventListener("change", onUpload);
    const first = items[0];
    useLayout(first.id, first.title, first.src ? await loadImg(first.src).catch(() => null) : null, first.url);
  }

  async function onUpload(e) {
    const f = e.target.files[0]; if (!f) return;
    const raw = await loadImg(URL.createObjectURL(f));
    const scale = Math.min(1, 1600 / Math.max(raw.naturalWidth, raw.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(raw.naturalWidth * scale); c.height = Math.round(raw.naturalHeight * scale);
    c.getContext("2d").drawImage(raw, 0, 0, c.width, c.height);
    const data = c.toDataURL("image/jpeg", 0.85);
    try { localStorage.setItem("azbz-layout-upload-img", data); localStorage.removeItem(KEY("upload")); } catch { alert("That image is too big to save on this device, but you can still draw on it now."); }
    await buildGallery();
    useLayout("upload", "My upload", await loadImg(data));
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
  $("#lb-undo").addEventListener("click", () => { if (strokes.length) { redo.push(strokes.pop()); save(); paint(ctx, W, H); } });
  $("#lb-redo").addEventListener("click", () => { if (redo.length) { strokes.push(redo.pop()); save(); paint(ctx, W, H); } });
  $("#lb-clear").addEventListener("click", () => { if (strokes.length && confirm("Clear all drawings on this layout?")) { strokes = []; redo = []; save(); paint(ctx, W, H); } });

  function exportBlob() {
    const w = bg ? Math.min(bg.naturalWidth, 2000) : 1600, h = Math.round(w / aspect);
    const c = document.createElement("canvas"); c.width = w; c.height = h;
    paint(c.getContext("2d"), w, h);
    return new Promise(r => c.toBlob(r, "image/png"));
  }
  const fileName = () => `${layoutTitle.replace(/\W+/g, "-").toLowerCase()}-play.png`;
  $("#lb-download").addEventListener("click", async () => {
    const url = URL.createObjectURL(await exportBlob());
    const a = Object.assign(document.createElement("a"), { href: url, download: fileName() });
    a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
  const shareBtn = $("#lb-share");
  if (navigator.canShare && navigator.canShare({ files: [new File([""], "x.png", { type: "image/png" })] })) {
    shareBtn.hidden = false;
    shareBtn.addEventListener("click", async () => {
      const file = new File([await exportBlob()], fileName(), { type: "image/png" });
      try { await navigator.share({ files: [file], title: layoutTitle }); } catch {}
    });
  }
  $("#lb-full").addEventListener("click", () => {
    const wrap = $("#layout-board");
    document.fullscreenElement ? document.exitFullscreen() : wrap.requestFullscreen?.();
  });
  document.addEventListener("fullscreenchange", resize);
  window.addEventListener("resize", resize);

  buildGallery();
})();
